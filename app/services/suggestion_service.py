from fastapi import HTTPException
from sqlalchemy import func, select

from app.levels import PERKS, has_perk
from app.models import Movie, MovieSuggestion
from app.services import tmdb_service, xp_service
from app.services.common import commit_or_409

MAX_PENDING_PER_USER = 10


def create(db, user, data):
    if not has_perk(user, "suggest_movies"):
        raise HTTPException(status_code=403, detail=f"Suggesting movies unlocks at level {PERKS['suggest_movies']}")
    pending = db.scalar(select(func.count(MovieSuggestion.id)).where(
        MovieSuggestion.user_id == user.id, MovieSuggestion.status == "pending"
    ))
    if pending >= MAX_PENDING_PER_USER:
        raise HTTPException(status_code=429, detail="Too many pending suggestions")
    if data.tmdb_id is not None:
        if db.scalar(select(Movie.id).where(Movie.tmdb_id == data.tmdb_id)) is not None:
            raise HTTPException(status_code=409, detail="This movie is already in the catalog")
        dup = select(MovieSuggestion.id).where(
            MovieSuggestion.tmdb_id == data.tmdb_id, MovieSuggestion.status == "pending"
        )
        if db.scalar(dup) is not None:
            raise HTTPException(status_code=409, detail="This movie was already suggested")
    elif db.scalar(select(Movie.id).where(func.lower(Movie.title) == data.title.lower(), Movie.year == data.year)):
        raise HTTPException(status_code=409, detail="This movie is already in the catalog")
    suggestion = MovieSuggestion(user_id=user.id, **data.model_dump())
    db.add(suggestion)
    db.commit()
    return suggestion


def list_mine(db, user_id):
    return db.scalars(
        select(MovieSuggestion).where(MovieSuggestion.user_id == user_id).order_by(MovieSuggestion.id.desc())
    ).all()


def list_all(db, status):
    stmt = select(MovieSuggestion).order_by(MovieSuggestion.id)
    if status:
        stmt = stmt.where(MovieSuggestion.status == status)
    return db.scalars(stmt).all()


def _get_pending(db, suggestion_id):
    suggestion = db.get(MovieSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    if suggestion.status != "pending":
        raise HTTPException(status_code=409, detail="Suggestion was already reviewed")
    return suggestion


def approve(db, suggestion_id, data):
    suggestion = _get_pending(db, suggestion_id)
    if suggestion.tmdb_id is not None:
        movie = tmdb_service.import_movie(db, tmdb_service.get_client(), suggestion.tmdb_id)
    else:
        movie = db.scalar(select(Movie).where(
            func.lower(Movie.title) == suggestion.title.lower(), Movie.year == suggestion.year
        ))
        if movie is None:
            movie = Movie(title=suggestion.title, year=suggestion.year, genre=data.genre, description=suggestion.note)
            db.add(movie)
            db.flush()
    suggestion.status = "approved"
    suggestion.movie_id = movie.id
    xp_service.award(db, suggestion.user_id, "suggestion", suggestion.id, xp_service.amount_for("suggestion"))
    commit_or_409(db, "Could not approve suggestion")
    return suggestion


def reject(db, suggestion_id):
    suggestion = _get_pending(db, suggestion_id)
    suggestion.status = "rejected"
    db.commit()
    return suggestion
