from datetime import date

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import joinedload, selectinload

from app.models import Credit, Movie, Person


def get_person(db, person_id):
    person = db.scalar(
        select(Person).options(selectinload(Person.credits).joinedload(Credit.movie)).where(Person.id == person_id)
    )
    if person is None:
        raise HTTPException(status_code=404, detail="Person not found")
    credits = sorted(
        person.credits,
        key=lambda c: c.movie.release_date or date(c.movie.year, 1, 1),
        reverse=True,
    )
    return {
        "id": person.id,
        "tmdb_id": person.tmdb_id,
        "name": person.name,
        "profile_url": person.profile_url,
        "known_for": person.known_for,
        "credits": credits,
    }


def movie_credits(db, movie_id):
    if db.get(Movie, movie_id) is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    return db.scalars(
        select(Credit).options(joinedload(Credit.person))
        .where(Credit.movie_id == movie_id)
        .order_by(Credit.role.desc(), Credit.position)
    ).all()
