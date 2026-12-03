from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.models import Credit, DubbingStudio, Follow, Person, Series, WatchlistItem
from app.services.common import title_matches

TARGETS = {
    "person": ("person_id", Person, "Person not found"),
    "series": ("series_id", Series, "Series not found"),
    "studio": ("studio_id", DubbingStudio, "Studio not found"),
}


def follow(db, user_id, target, target_id):
    column, model, missing = TARGETS[target]
    if db.get(model, target_id) is None:
        raise HTTPException(status_code=404, detail=missing)
    exists = db.scalar(select(Follow.id).where(Follow.user_id == user_id, getattr(Follow, column) == target_id))
    if exists is None:
        db.add(Follow(user_id=user_id, **{column: target_id}))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()


def unfollow(db, user_id, target, target_id):
    column, model, missing = TARGETS[target]
    follow_row = db.scalar(select(Follow).where(Follow.user_id == user_id, getattr(Follow, column) == target_id))
    if follow_row is None:
        if db.get(model, target_id) is None:
            raise HTTPException(status_code=404, detail=missing)
        return
    db.delete(follow_row)
    db.commit()


def my_follows(db, user_id):
    def targets(model, column):
        return db.scalars(
            select(model).join(Follow, getattr(Follow, column) == model.id)
            .where(Follow.user_id == user_id).order_by(Follow.id.desc())
        ).all()

    return {
        "people": targets(Person, "person_id"),
        "series": targets(Series, "series_id"),
        "studios": targets(DubbingStudio, "studio_id"),
    }


def suggested_people(db, user_id, limit=10):
    """People who appear most in the movies this user has watched, not followed yet."""
    followed = select(Follow.person_id).where(Follow.user_id == user_id, Follow.person_id.is_not(None))
    together = func.count(func.distinct(Credit.movie_id)).label("together")
    stmt = (
        select(Person, together)
        .join(Credit, Credit.person_id == Person.id)
        .join(WatchlistItem, WatchlistItem.movie_id == Credit.movie_id)
        .where(WatchlistItem.user_id == user_id, WatchlistItem.status == "watched", Person.id.not_in(followed))
        .group_by(Person.id)
        .having(together >= 2)
        .order_by(together.desc(), Person.id)
        .limit(limit)
    )
    return [{"person": p, "watched_together": n} for p, n in db.execute(stmt).all()]


def list_series(db, q=None, limit=50, offset=0):
    stmt = select(Series)
    if q:
        stmt = stmt.where(title_matches(Series, q))
    return db.scalars(stmt.order_by(Series.id.desc()).limit(limit).offset(offset)).all()


def get_series(db, series_id):
    series = db.scalar(select(Series).options(selectinload(Series.episodes)).where(Series.id == series_id))
    if series is None:
        raise HTTPException(status_code=404, detail="Series not found")
    return series
