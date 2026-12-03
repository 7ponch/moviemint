from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app import preferences
from app.models import Episode, Follow, Notification, Person, Series, User

PERSON_MOVIE_MAX_AGE_DAYS = 90


def notify(db, user_ids, kind, title, link, dedupe_key):
    """Insert one notification per user who has this kind switched on; duplicates (same dedupe_key) are skipped."""
    user_ids = list(dict.fromkeys(user_ids))
    if not user_ids:
        return
    prefs = dict(db.execute(select(User.id, User.preferences).where(User.id.in_(user_ids))).all())
    wanted = [uid for uid in user_ids if uid in prefs and getattr(preferences.load(prefs[uid]).notify, kind)]
    rows = [
        {"user_id": uid, "kind": kind, "title": title[:300], "link": link[:300], "dedupe_key": dedupe_key[:100]}
        for uid in wanted
    ]
    if rows:
        db.execute(insert(Notification).values(rows).on_conflict_do_nothing(constraint="uq_notifications_user_dedupe"))


def _followers(db, **target):
    column, value = next(iter(target.items()))
    return db.scalars(select(Follow.user_id).where(getattr(Follow, column) == value)).all()


def on_level_up(db, user_id, level, rank):
    notify(db, [user_id], "level_up", f"You reached level {level} ({rank})", "profile.html", f"level:{level}")


def on_playlist_liked(db, playlist, liker, like_id):
    notify(
        db, [playlist.owner_id], "playlist_like",
        f"{liker.username} liked your playlist {playlist.title}",
        f"playlist.html?id={playlist.id}", f"playlist_like:{like_id}",
    )


def on_movie_credits(db, movie, person_ids):
    if not person_ids or movie.release_date is None:
        return
    if movie.release_date < date.today() - timedelta(days=PERSON_MOVIE_MAX_AGE_DAYS):
        return
    for person in db.scalars(select(Person).where(Person.id.in_(person_ids))).all():
        notify(
            db, _followers(db, person_id=person.id), "person_movie",
            f"{person.name} has a new film: {movie.title} ({movie.year})",
            f"movie.html?id={movie.id}", f"person_movie:{person.id}:{movie.id}",
        )


def on_dub_added(db, dub):
    studio, movie = dub.studio, dub.movie
    followers = [uid for uid in _followers(db, studio_id=studio.id) if uid != dub.added_by]
    notify(
        db, followers, "studio_dub",
        f"{studio.name} dubbed {movie.title} ({dub.language})",
        f"movie.html?id={movie.id}", f"studio_dub:{dub.id}",
    )


def send_episode_notifications(db, today=None):
    today = today or date.today()
    episodes = db.scalars(
        select(Episode).where(Episode.notified.is_(False), Episode.air_date.is_not(None), Episode.air_date <= today)
        .order_by(Episode.series_id, Episode.season, Episode.number)
    ).all()
    for episode in episodes:
        series = db.get(Series, episode.series_id)
        label = f"S{episode.season}E{episode.number}"
        notify(
            db, _followers(db, series_id=series.id), "episode",
            f"New episode of {series.title}: {label} {episode.title}".strip(),
            f"series.html?id={series.id}", f"episode:{episode.id}",
        )
        episode.notified = True
    db.commit()
    return len(episodes)


def send_premiere_notifications(db, today=None):
    from app.services import extras_service
    sent = 0
    for movie, user_ids in extras_service.premiere_candidates(db, today):
        notify(
            db, user_ids, "premiere", f"{movie.title} is out now — it is on your watchlist",
            f"movie.html?id={movie.id}", f"premiere:{movie.id}",
        )
        sent += 1
    db.commit()
    return sent


def list_for_user(db, user_id, unread_only=False, limit=50):
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    return db.scalars(stmt.order_by(Notification.id.desc()).limit(limit)).all()


def unread_count(db, user_id):
    return db.scalar(select(func.count(Notification.id)).where(
        Notification.user_id == user_id, Notification.read_at.is_(None)
    ))


def mark_read(db, user_id, notification_id):
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user_id:
        raise HTTPException(status_code=404, detail="Notification not found")
    if notification.read_at is None:
        notification.read_at = datetime.now(timezone.utc)
        db.commit()
    return notification


def mark_all_read(db, user_id):
    db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(timezone.utc))
    )
    db.commit()
