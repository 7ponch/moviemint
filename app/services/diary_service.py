"""Watch diary: one entry per viewing. Marking a film watched adds today's entry automatically."""
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import delete, extract, func, select
from sqlalchemy.orm import joinedload

from app.models import DiaryEntry, Movie, WatchlistItem
from app.services import movie_service, xp_service

AUTO_UNDO_WINDOW = timedelta(hours=24)


def _has_entry(db, user_id, movie_id):
    return db.scalar(select(DiaryEntry.id).where(DiaryEntry.user_id == user_id, DiaryEntry.movie_id == movie_id).limit(1)) is not None


def on_marked_watched(db, user_id, movie_id):
    """Called by the watchlist when a film becomes 'watched'; the first viewing gets a diary line for today."""
    if not _has_entry(db, user_id, movie_id):
        db.add(DiaryEntry(user_id=user_id, movie_id=movie_id, watched_on=date.today()))


def on_unmarked_watched(db, user_id, movie_id):
    """Undo a mistaken 'watched' click: drop untouched automatic entries made in the last day."""
    db.execute(delete(DiaryEntry).where(
        DiaryEntry.user_id == user_id, DiaryEntry.movie_id == movie_id, DiaryEntry.rating.is_(None),
        DiaryEntry.note == "", DiaryEntry.rewatch.is_(False),
        DiaryEntry.created_at >= datetime.now(timezone.utc) - AUTO_UNDO_WINDOW,
    ))


def _get_entry(db, user_id, entry_id):
    entry = db.get(DiaryEntry, entry_id)
    if entry is None or entry.user_id != user_id:
        raise HTTPException(status_code=404, detail="Diary entry not found")
    return entry


def _check_date(value):
    if value > date.today():
        raise HTTPException(status_code=422, detail="The watch date cannot be in the future")
    if value.year < 1888:
        raise HTTPException(status_code=422, detail="That date is too early")


def add_entry(db, user_id, data):
    movie = movie_service.get_movie(db, data.movie_id)
    watched_on = data.watched_on or date.today()
    _check_date(watched_on)
    if movie.release_date and watched_on < movie.release_date - timedelta(days=400):
        raise HTTPException(status_code=422, detail="That date is before the film came out")
    rewatch = data.rewatch if data.rewatch is not None else _has_entry(db, user_id, movie.id)
    entry = DiaryEntry(user_id=user_id, movie_id=movie.id, watched_on=watched_on, rating=data.rating,
                       rewatch=rewatch, note=data.note)
    db.add(entry)
    item = db.scalar(select(WatchlistItem).where(WatchlistItem.user_id == user_id, WatchlistItem.movie_id == movie.id))
    if item is None:
        db.add(WatchlistItem(user_id=user_id, movie_id=movie.id, status="watched"))
        db.flush()
        xp_service.on_watched(db, user_id, movie)
    elif item.status != "watched":
        item.status = "watched"
        xp_service.on_watched(db, user_id, movie)
    db.commit()
    db.refresh(entry)
    return entry


def update_entry(db, user_id, entry_id, data):
    entry = _get_entry(db, user_id, entry_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("watched_on") is not None:
        _check_date(changes["watched_on"])
        entry.watched_on = changes["watched_on"]
    if changes.get("clear_rating"):
        entry.rating = None
    elif changes.get("rating") is not None:
        entry.rating = changes["rating"]
    if changes.get("rewatch") is not None:
        entry.rewatch = changes["rewatch"]
    if changes.get("note") is not None:
        entry.note = changes["note"]
    db.commit()
    db.refresh(entry)
    return entry


def delete_entry(db, user_id, entry_id):
    entry = _get_entry(db, user_id, entry_id)
    db.delete(entry)
    db.commit()


def diary(db, user_id, year=None, movie_id=None):
    years = sorted({int(y) for y in db.scalars(
        select(extract("year", DiaryEntry.watched_on)).where(DiaryEntry.user_id == user_id).distinct()
    ).all()}, reverse=True)
    stmt = select(DiaryEntry).options(joinedload(DiaryEntry.movie)).where(DiaryEntry.user_id == user_id)
    if year is not None:
        stmt = stmt.where(extract("year", DiaryEntry.watched_on) == year)
    if movie_id is not None:
        stmt = stmt.where(DiaryEntry.movie_id == movie_id)
    items = db.scalars(stmt.order_by(DiaryEntry.watched_on.desc(), DiaryEntry.id.desc())).all()

    by_month = [0] * 12
    for e in items:
        by_month[e.watched_on.month - 1] += 1
    ratings = [e.rating for e in items if e.rating]
    return {
        "year": year,
        "years": years,
        "items": items,
        "stats": {
            "entries": len(items),
            "films": len({e.movie_id for e in items}),
            "rewatches": sum(1 for e in items if e.rewatch),
            "minutes": sum(e.movie.runtime or 0 for e in items),
            "average_rating": round(sum(ratings) / len(ratings), 1) if ratings else None,
            "by_month": by_month,
        },
    }
