"""Franchises, similar films, rating histogram, release calendar and the "what to watch tonight" picker."""
import random
from calendar import monthrange
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app import preferences
from app.models import Collection, Movie, Review, User, WatchlistItem, WatchProvider
from app.services import community_service, movie_service
from app.services.home_service import score

SIMILAR_SIZE = 12
UPCOMING_SIZE = 12
TONIGHT_SIZE = 12
CANDIDATES = 400

MOODS = {
    "light": ("Comedy", "Animation", "Family", "Music"),
    "thrill": ("Thriller", "Action", "Crime", "Mystery"),
    "scary": ("Horror", "Mystery", "Thriller"),
    "deep": ("Drama", "History", "War", "Documentary"),
    "romance": ("Romance", "Music", "Comedy"),
    "epic": ("Adventure", "Fantasy", "Science Fiction", "Western", "War"),
    "mind": ("Science Fiction", "Mystery", "Thriller", "Animation"),
}
STREAM_KINDS = ("flatrate", "free", "ads")


# ---------- franchise & similar ----------

def _collection_out(db, collection):
    movies = db.scalars(
        select(Movie).where(Movie.collection_id == collection.id)
        .order_by(Movie.release_date.asc().nulls_last(), Movie.year, Movie.id)
    ).all()
    return {
        "id": collection.id, "tmdb_id": collection.tmdb_id, "name": collection.name, "overview": collection.overview,
        "poster_url": collection.poster_url, "backdrop_url": collection.backdrop_url, "movies": movies,
        "translations": collection.translations or {},
    }


def get_collection(db, collection_id):
    collection = db.get(Collection, collection_id)
    if collection is None:
        raise HTTPException(status_code=404, detail="Collection not found")
    return _collection_out(db, collection)


def list_collections(db):
    size = func.count(Movie.id).label("size")
    rows = db.execute(
        select(Collection, size).join(Movie, Movie.collection_id == Collection.id)
        .group_by(Collection.id).having(size >= 2).order_by(size.desc(), Collection.name)
    ).all()
    return [_collection_out(db, c) for c, _ in rows]


def related(db, movie_id):
    movie = movie_service.get_movie(db, movie_id)
    collection = None
    exclude = {movie.id}
    if movie.collection_id:
        collection = _collection_out(db, movie.collection)
        if len(collection["movies"]) < 2:
            collection = None
        else:
            exclude |= {m.id for m in collection["movies"]}

    similar = []
    tmdb_ids = [i for i in (movie.similar_tmdb_ids or []) if isinstance(i, int)]
    if tmdb_ids:
        found = {m.tmdb_id: m for m in db.scalars(select(Movie).where(Movie.tmdb_id.in_(tmdb_ids))).all()}
        similar = [found[i] for i in tmdb_ids if i in found and found[i].id not in exclude][:SIMILAR_SIZE]
    if len(similar) < SIMILAR_SIZE:
        taken = exclude | {m.id for m in similar}
        similar += db.scalars(
            select(Movie).where(func.lower(Movie.genre) == movie.genre.lower(), Movie.id.not_in(taken), score >= 6.5)
            .order_by(func.abs(Movie.year - movie.year) // 10, score.desc(), Movie.id)
            .limit(SIMILAR_SIZE - len(similar))
        ).all()
    return {"collection": collection, "similar": similar}


def histogram(db, movie_id, viewer=None):
    movie_service.get_movie(db, movie_id)
    rows = dict(db.execute(select(Review.rating, func.count(Review.id)).where(Review.movie_id == movie_id)
                           .group_by(Review.rating)).all())
    counts = [rows.get(r, 0) for r in range(1, 11)]
    total = sum(counts)
    mine = None
    if viewer is not None:
        mine = db.scalar(select(Review.rating).where(Review.movie_id == movie_id, Review.user_id == viewer.id))
    return {
        "counts": counts, "total": total, "mine": mine,
        "average": round(sum(r * c for r, c in zip(range(1, 11), counts)) / total, 1) if total else None,
    }


# ---------- release calendar ----------

def calendar(db, month, viewer=None):
    try:
        year, mon = (int(p) for p in month.split("-"))
        first = date(year, mon, 1)
    except ValueError:
        raise HTTPException(status_code=422, detail="Month must look like 2026-12")
    last = date(year, mon, monthrange(year, mon)[1])
    movies = db.scalars(
        select(Movie).where(Movie.release_date.between(first, last))
        .order_by(Movie.release_date, score.desc(), Movie.id)
    ).all()
    days = {}
    for m in movies:
        days.setdefault(m.release_date, []).append(m)
    upcoming = db.scalars(
        select(Movie).where(Movie.release_date > date.today()).order_by(Movie.release_date, Movie.id).limit(UPCOMING_SIZE)
    ).all()
    planned = []
    if viewer is not None:
        ids = [m.id for m in movies] + [m.id for m in upcoming]
        planned = db.scalars(select(WatchlistItem.movie_id).where(
            WatchlistItem.user_id == viewer.id, WatchlistItem.status == "planned", WatchlistItem.movie_id.in_(ids or [-1])
        )).all()
    return {
        "month": f"{year:04d}-{mon:02d}",
        "days": [{"date": d, "movies": ms} for d, ms in sorted(days.items())],
        "planned_ids": planned,
        "upcoming": upcoming,
    }


# ---------- what to watch tonight ----------

def _runtime_label(minutes):
    return f"{minutes // 60}h {minutes % 60:02d}m" if minutes >= 60 else f"{minutes}m"


def tonight(db, me, mood=None, max_runtime=None, providers=(), friends=(), shuffle=False, limit=TONIGHT_SIZE):
    group = [me]
    if friends:
        allowed = community_service.friend_ids(db, me.id)
        wanted = [i for i in dict.fromkeys(friends) if i != me.id]
        if any(i not in allowed for i in wanted):
            raise HTTPException(status_code=403, detail="You can only pick together with friends who follow you back")
        group += db.scalars(select(User).where(User.id.in_(wanted), User.banned_at.is_(None))).all()
    member_ids = [u.id for u in group]
    prefs = {u.id: preferences.load(u.preferences) for u in group}
    region = prefs[me.id].region

    watched = select(WatchlistItem.movie_id).where(WatchlistItem.user_id.in_(member_ids), WatchlistItem.status == "watched")
    planned_rows = db.execute(select(WatchlistItem.movie_id, WatchlistItem.user_id).where(
        WatchlistItem.user_id.in_(member_ids), WatchlistItem.status == "planned")).all()
    planned_by = {}
    for movie_id, user_id in planned_rows:
        planned_by.setdefault(movie_id, []).append(user_id)

    filters = [Movie.id.not_in(watched), or_(Movie.release_date.is_(None), Movie.release_date <= date.today())]
    if mood in MOODS:
        filters.append(Movie.genre.in_(MOODS[mood]))
    if max_runtime:
        filters.append(Movie.runtime.is_not(None))
        filters.append(Movie.runtime <= max_runtime)
    provider_names = {}
    if providers:
        matches = []
        for name in providers:
            if name == "free":
                matches.append(WatchProvider.kind.in_(("free", "ads")))
            else:
                matches.append(WatchProvider.provider_name.istartswith(name, autoescape=True))
        stream = select(WatchProvider.movie_id).where(
            WatchProvider.region == region, WatchProvider.kind.in_(STREAM_KINDS), or_(*matches))
        filters.append(or_(Movie.id.in_(stream), Movie.free_stream_url.is_not(None)) if "free" in providers
                       else Movie.id.in_(stream))

    base = select(Movie).where(*filters)
    candidates = {m.id: m for m in db.scalars(base.order_by(score.desc(), Movie.id).limit(CANDIDATES)).all()}
    if planned_by:
        for m in db.scalars(base.where(Movie.id.in_(list(planned_by)))).all():
            candidates[m.id] = m
    if not candidates:
        return {"group": group, "picks": []}

    ids = list(candidates)
    for movie_id, name in db.execute(select(WatchProvider.movie_id, WatchProvider.provider_name).where(
            WatchProvider.movie_id.in_(ids), WatchProvider.region == region, WatchProvider.kind.in_(STREAM_KINDS))
            .order_by(WatchProvider.id)).all():
        names = provider_names.setdefault(movie_id, [])
        if name not in names and len(names) < 3:
            names.append(name)

    users = {u.id: u for u in group}
    rng = random.Random() if shuffle else None
    picks = []
    for m in candidates.values():
        rating = m.rating if m.reviews_count else (m.tmdb_rating or 0)
        who = planned_by.get(m.id, [])
        fans = [uid for uid in member_ids if m.genre in prefs[uid].favorite_genres]
        points = rating + 3 * len(who) + 1.2 * len(fans) + (0.6 if m.section == "hidden_gem" else 0)
        if len(group) > 1 and len(who) == len(group):
            points += 4  # everybody already wants it
        if rng:
            points += rng.uniform(0, 3)
        reasons = []
        if who:
            if len(group) == 1:
                reasons.append("In your watchlist")
            else:
                names = [users[u].username if u != me.id else "you" for u in who]
                reasons.append(("Everyone wants it" if len(who) == len(group) else f"Wanted by {', '.join(names)}"))
        if rating:
            reasons.append(f"Rated {rating:.1f}")
        if fans:
            reasons.append(f"{m.genre} — a favourite genre")
        if m.runtime:
            reasons.append(_runtime_label(m.runtime))
        if m.section == "hidden_gem":
            reasons.append("Hidden gem")
        picks.append({
            "movie": m, "score": round(points, 2), "reasons": reasons,
            "planned_by": [users[u] for u in who], "providers": provider_names.get(m.id, []),
        })
    picks.sort(key=lambda p: (-p["score"], p["movie"].id))
    return {"group": group, "picks": picks[:limit]}


def premiere_candidates(db, today=None):
    """Movies that came out in the last three days, with the users who have them planned."""
    today = today or date.today()
    rows = db.execute(
        select(Movie, WatchlistItem.user_id).join(WatchlistItem, WatchlistItem.movie_id == Movie.id)
        .where(Movie.release_date.between(today - timedelta(days=3), today), WatchlistItem.status == "planned")
    ).all()
    grouped = {}
    for movie, user_id in rows:
        grouped.setdefault(movie.id, (movie, []))[1].append(user_id)
    return list(grouped.values())
