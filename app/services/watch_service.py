from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload

from app.config import settings
from app.levels import PERKS, has_perk
from app.models import DubbingStudio, MovieDub, WatchProvider
from app.models.user import ROLE_ADMIN
from app.services import movie_service, notification_service
from app.services.common import commit_or_409


def _require_dub_perk(user):
    if not has_perk(user, "add_dubs"):
        raise HTTPException(status_code=403, detail=f"Adding dubbing info unlocks at level {PERKS['add_dubs']}")


def where_to_watch(db, movie_id, region=None):
    movie = movie_service.get_movie(db, movie_id)
    region = (region or settings.tmdb_region).upper()
    rows = db.scalars(
        select(WatchProvider)
        .where(WatchProvider.movie_id == movie_id, WatchProvider.region == region)
        .order_by(WatchProvider.id)
    ).all()
    providers = {kind: [] for kind in ("flatrate", "free", "ads", "rent", "buy")}
    for row in rows:
        providers[row.kind].append({"name": row.provider_name, "logo_url": row.logo_url})
    return {
        "region": region,
        "link": rows[0].link if rows else None,
        "providers": providers,
        "free_stream_url": movie.free_stream_url,
        "dubs": list_dubs(db, movie_id),
    }


def list_dubs(db, movie_id):
    return db.scalars(
        select(MovieDub).options(joinedload(MovieDub.studio))
        .where(MovieDub.movie_id == movie_id)
        .order_by(MovieDub.language, MovieDub.id)
    ).all()


def _name_taken(db, name, exclude_id=None):
    stmt = select(DubbingStudio.id).where(func.lower(DubbingStudio.name) == name.lower())
    if exclude_id is not None:
        stmt = stmt.where(DubbingStudio.id != exclude_id)
    return db.scalar(stmt) is not None


def list_studios(db, q=None):
    stmt = select(DubbingStudio).order_by(func.lower(DubbingStudio.name))
    if q:
        stmt = stmt.where(DubbingStudio.name.icontains(q, autoescape=True))
    return db.scalars(stmt).all()


def get_studio(db, studio_id):
    studio = db.scalar(
        select(DubbingStudio)
        .options(selectinload(DubbingStudio.dubs).joinedload(MovieDub.movie))
        .where(DubbingStudio.id == studio_id)
    )
    if studio is None:
        raise HTTPException(status_code=404, detail="Studio not found")
    return studio


def create_studio(db, user, data):
    _require_dub_perk(user)
    if _name_taken(db, data.name):
        raise HTTPException(status_code=409, detail="Studio already exists")
    studio = DubbingStudio(created_by=user.id, **data.model_dump())
    db.add(studio)
    commit_or_409(db, "Studio already exists")
    return studio


def update_studio(db, studio_id, data):
    studio = get_studio(db, studio_id)
    changes = {k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None}
    if changes.get("url") == "":
        changes["url"] = None
    if "name" in changes and _name_taken(db, changes["name"], exclude_id=studio_id):
        raise HTTPException(status_code=409, detail="Studio already exists")
    for field, value in changes.items():
        setattr(studio, field, value)
    commit_or_409(db, "Studio already exists")
    return studio


def delete_studio(db, studio_id):
    db.delete(get_studio(db, studio_id))
    db.commit()


def add_dub(db, movie_id, user, data):
    _require_dub_perk(user)
    movie_service.get_movie(db, movie_id)
    if db.get(DubbingStudio, data.studio_id) is None:
        raise HTTPException(status_code=404, detail="Studio not found")
    exists = db.scalar(select(MovieDub.id).where(
        MovieDub.movie_id == movie_id, MovieDub.studio_id == data.studio_id, MovieDub.language == data.language
    ))
    if exists is not None:
        raise HTTPException(status_code=409, detail="This dub is already listed")
    dub = MovieDub(movie_id=movie_id, added_by=user.id, **data.model_dump())
    db.add(dub)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This dub is already listed")
    db.refresh(dub)
    notification_service.on_dub_added(db, dub)
    commit_or_409(db, "This dub is already listed")
    return db.scalar(select(MovieDub).options(joinedload(MovieDub.studio)).where(MovieDub.id == dub.id))


def delete_dub(db, dub_id, user):
    dub = db.get(MovieDub, dub_id)
    if dub is None:
        raise HTTPException(status_code=404, detail="Dub not found")
    if dub.added_by != user.id and user.role != ROLE_ADMIN:
        raise HTTPException(status_code=403, detail="Only the person who added it or an admin can remove it")
    db.delete(dub)
    db.commit()
