import logging
from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import case, func, select
from sqlalchemy.orm import joinedload, selectinload

from app.models import Credit, Follow, Movie, Person, WatchlistItem
from app.models.person import CREDIT_ROLES
from app.services import tmdb_service
from app.services.home_service import score
from app.tmdb import TMDBError

log = logging.getLogger(__name__)

ROLE_ORDER = case({r: i for i, r in enumerate(("director", "writer", "actor", "composer", "cinematographer"))},
                  value=Credit.role, else_=9)
PEOPLE_PAGE = 48


def _fill_details(db, person):
    """Fetch the biography once (and again after a month); the page still works when TMDB is unreachable."""
    if person.tmdb_id is None:
        return
    fetched = person.details_fetched_at
    if fetched and datetime.now(timezone.utc) - fetched < tmdb_service.PERSON_DETAILS_TTL:
        return
    try:
        tmdb_service.refresh_person(db, tmdb_service.get_client(), person)
    except (TMDBError, HTTPException) as exc:
        db.rollback()
        log.info("No TMDB details for person %s: %s", person.id, exc)


def get_person(db, person_id):
    person = db.get(Person, person_id)
    if person is None:
        raise HTTPException(status_code=404, detail="Person not found")
    _fill_details(db, person)
    person = db.scalar(
        select(Person).options(selectinload(Person.credits).joinedload(Credit.movie)).where(Person.id == person_id)
    )
    credits = sorted(
        person.credits,
        key=lambda c: c.movie.release_date or date(c.movie.year, 1, 1),
        reverse=True,
    )
    followers = db.scalar(select(func.count(Follow.id)).where(Follow.person_id == person.id))
    return {
        "id": person.id,
        "tmdb_id": person.tmdb_id,
        "name": person.name,
        "profile_url": person.profile_url,
        "known_for": person.known_for,
        "biography": person.biography,
        "birthday": person.birthday,
        "deathday": person.deathday,
        "place_of_birth": person.place_of_birth,
        "translations": person.translations or {},
        "followers_count": followers or 0,
        "credits": credits,
    }


def movie_credits(db, movie_id):
    if db.get(Movie, movie_id) is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    return db.scalars(
        select(Credit).options(joinedload(Credit.person))
        .where(Credit.movie_id == movie_id)
        .order_by(ROLE_ORDER, Credit.position)
    ).all()


def list_people(db, role=None, q=None, limit=PEOPLE_PAGE, offset=0):
    """People in the catalogue, the ones with the most (and most watched) films first."""
    films = func.count(func.distinct(Credit.movie_id)).label("films")
    watchers = (select(func.count(WatchlistItem.id)).where(WatchlistItem.movie_id == Credit.movie_id)
                .correlate(Credit).scalar_subquery())
    reach = func.sum(watchers).label("reach")
    query = select(Person, films, reach).join(Credit, Credit.person_id == Person.id)
    if role in CREDIT_ROLES:
        query = query.where(Credit.role == role)
    if q:
        query = query.where(Person.name.icontains(q.strip(), autoescape=True))
    rows = db.execute(
        query.group_by(Person.id)
        .order_by(func.coalesce(reach, 0).desc(), films.desc(), Person.popularity.desc().nulls_last(), Person.id)
        .limit(limit).offset(offset)
    ).all()
    ids = [p.id for p, _, _ in rows]
    roles = {}
    if ids:
        for person_id, r in db.execute(select(Credit.person_id, Credit.role).where(Credit.person_id.in_(ids)).distinct()):
            roles.setdefault(person_id, []).append(r)
    return [{"person": p, "films_count": n, "roles": sorted(roles.get(p.id, []), key=CREDIT_ROLES.index)}
            for p, n, _ in rows]


def followed_films(db, user_id, limit=24):
    """Newest films of the people the user follows, one row per film."""
    followed = select(Follow.person_id).where(Follow.user_id == user_id, Follow.person_id.is_not(None))
    rows = db.execute(
        select(Movie, Person, Credit.role).join(Credit, Credit.movie_id == Movie.id).join(Person, Person.id == Credit.person_id)
        .where(Credit.person_id.in_(followed))
        .order_by(Movie.release_date.desc().nulls_last(), Movie.year.desc(), score.desc(), Movie.id)
        .limit(limit * 3)
    ).all()
    out, seen = [], {}
    for movie, person, role in rows:
        if movie.id in seen:
            seen[movie.id]["people"].append({"person": person, "role": role})
            continue
        if len(out) == limit:
            continue
        item = {"movie": movie, "people": [{"person": person, "role": role}]}
        seen[movie.id] = item
        out.append(item)
    return out
