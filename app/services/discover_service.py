from datetime import date, datetime, timedelta, timezone

from sqlalchemy import and_, func, select
from sqlalchemy.orm import joinedload, selectinload

from app import preferences
from app.models import DubbingStudio, Movie, Person, Playlist, PlaylistItem, Review, Series, User, WatchlistItem
from app.services.common import title_matches
from app.services.home_service import score
from app.services.playlist_service import summary

MAX_WATCHER_IDS = 100
FALLBACK_DAYS = 365
FALLBACK_MIN_SCORE = 6.5
WATCHER_AVATARS = 3
# Hidden exactly when /me/settings would report show_activity = false (pydantic's falsy values, any case).
# Compared as text via ->> (no SQL ::boolean cast), so odd stored values can never raise an error.
SHOWS_ACTIVITY = func.lower(
    func.coalesce(User.preferences.op("->>")("show_activity"), "true")
).not_in(["false", "f", "no", "n", "off", "0"])


def genres(db):
    count = func.count(Movie.id).label("count")
    rows = db.execute(select(Movie.genre, count).group_by(Movie.genre).order_by(count.desc(), Movie.genre)).all()
    return [{"name": name, "count": n} for name, n in rows]


def trending(db, days, genre=None, limit=12):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    viewers = func.count(WatchlistItem.id).label("viewers")
    stmt = (
        select(Movie, viewers)
        .join(WatchlistItem, WatchlistItem.movie_id == Movie.id)
        .where(WatchlistItem.created_at >= since)
        .group_by(Movie.id)
        .order_by(viewers.desc(), Movie.id.desc())
        .limit(limit)
    )
    if genre:
        stmt = stmt.where(func.lower(Movie.genre) == genre.lower())
    items = [{"movie": m, "viewers": n} for m, n in db.execute(stmt).all()]
    if len(items) < limit:
        items += _trending_fallback(db, genre, limit - len(items), {i["movie"].id for i in items})
    return items


def _trending_fallback(db, genre, limit, exclude):
    """Few people tracked anything lately: top the list up with well-rated recent releases."""
    today = date.today()
    released = func.coalesce(Movie.release_date, func.make_date(Movie.year, 1, 1))
    stmt = (
        select(Movie)
        .where(released.between(today - timedelta(days=FALLBACK_DAYS), today), score >= FALLBACK_MIN_SCORE)
        .order_by(score.desc(), Movie.id.desc())
        .limit(limit)
    )
    if exclude:
        stmt = stmt.where(Movie.id.not_in(exclude))
    if genre:
        stmt = stmt.where(func.lower(Movie.genre) == genre.lower())
    return [{"movie": m, "viewers": 0} for m in db.scalars(stmt).all()]


def _taste_genres(db, user):
    prefs = preferences.load(user.preferences)
    if prefs.favorite_genres:
        return prefs.favorite_genres, "favorite"
    liked = (
        select(Movie.genre, func.count(Movie.id).label("n"))
        .join(WatchlistItem, WatchlistItem.movie_id == Movie.id)
        .outerjoin(Review, and_(Review.movie_id == Movie.id, Review.user_id == user.id))
        .where(
            WatchlistItem.user_id == user.id,
            WatchlistItem.status == "watched",
            func.coalesce(Review.rating, 7) >= 7,
        )
        .group_by(Movie.genre)
        .order_by(func.count(Movie.id).desc())
        .limit(3)
    )
    return [g for g, _ in db.execute(liked).all()], "history"


def recommendations(db, user, limit=20):
    prefs = preferences.load(user.preferences)
    taste, source = _taste_genres(db, user)
    stmt = select(Movie)
    if prefs.recs_hide_watchlist:
        stmt = stmt.where(Movie.id.not_in(select(WatchlistItem.movie_id).where(WatchlistItem.user_id == user.id)))
    if not prefs.recs_include_gems:
        stmt = stmt.where(Movie.section != "hidden_gem")
    ordered = stmt.order_by(score.desc(), Movie.id.desc())

    results, seen = [], set()
    if taste:
        lowered = [g.lower() for g in taste]
        by_genre = {g.lower(): g for g in taste}
        for movie in db.scalars(ordered.where(func.lower(Movie.genre).in_(lowered)).limit(limit)).all():
            label = by_genre[movie.genre.lower()]
            reason = f"Because you like {label}" if source == "favorite" else f"More {label}, like what you watched"
            results.append({"movie": movie, "reason": reason})
            seen.add(movie.id)
    if len(results) < limit:
        for movie in db.scalars(ordered.where(Movie.id.not_in(seen or {0})).limit(limit - len(results))).all():
            results.append({"movie": movie, "reason": "Highly rated on MovieMint"})
    return results


def watchers(db, movie_ids):
    movie_ids = list(dict.fromkeys(movie_ids))[:MAX_WATCHER_IDS]
    if not movie_ids:
        return []
    counts = dict(db.execute(
        select(WatchlistItem.movie_id, func.count(WatchlistItem.id))
        .where(WatchlistItem.movie_id.in_(movie_ids))
        .group_by(WatchlistItem.movie_id)
    ).all())
    ranked = (
        select(
            WatchlistItem.movie_id,
            User.id.label("user_id"),
            func.row_number().over(
                partition_by=WatchlistItem.movie_id, order_by=(WatchlistItem.created_at.desc(), WatchlistItem.id.desc())
            ).label("rn"),
        )
        .join(User, User.id == WatchlistItem.user_id)
        .where(WatchlistItem.movie_id.in_(movie_ids), SHOWS_ACTIVITY)
        .subquery()
    )
    rows = db.execute(select(ranked.c.movie_id, ranked.c.user_id).where(ranked.c.rn <= WATCHER_AVATARS)).all()
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({r.user_id for r in rows}))).all()} if rows else {}
    shown = {}
    for movie_id, user_id in rows:
        shown.setdefault(movie_id, []).append(users[user_id])
    return [
        {"movie_id": mid, "count": counts.get(mid, 0), "users": shown.get(mid, [])}
        for mid in movie_ids
    ]


def search(db, q):
    like = q.strip()
    movies = db.scalars(
        select(Movie).where(title_matches(Movie, like)).order_by(score.desc(), Movie.id.desc()).limit(8)
    ).all()
    series = db.scalars(
        select(Series).where(title_matches(Series, like)).order_by(Series.id.desc()).limit(5)
    ).all()
    people = db.scalars(
        select(Person).where(Person.name.icontains(like, autoescape=True)).order_by(Person.id).limit(5)
    ).all()
    studios = db.scalars(
        select(DubbingStudio).where(DubbingStudio.name.icontains(like, autoescape=True)).order_by(DubbingStudio.name).limit(5)
    ).all()
    playlists = db.scalars(
        select(Playlist)
        .options(joinedload(Playlist.owner), selectinload(Playlist.items).joinedload(PlaylistItem.movie))
        .where(Playlist.is_public.is_(True), Playlist.title.icontains(like, autoescape=True))
        .order_by(Playlist.likes_count.desc(), Playlist.id.desc())
        .limit(5)
    ).unique().all()
    users = db.scalars(
        select(User).where(User.username.icontains(like, autoescape=True), User.banned_at.is_(None))
        .order_by(func.length(User.username), User.xp.desc()).limit(6)
    ).all()
    return {
        "movies": movies,
        "users": users,
        "series": series,
        "people": people,
        "studios": studios,
        "playlists": [summary(p) for p in playlists],
    }
