from datetime import date, datetime, timedelta, timezone

from sqlalchemy import case, func, select
from sqlalchemy.orm import joinedload

from app.levels import LONG_REVIEW_CHARS, PERKS, xp_for_level
from app.models import Movie, Review, User, WatchlistItem
from app.services import playlist_service, xp_service

SECTION_SIZE = 12
REVIEWS_SIZE = 6
BEST_NEW_DAYS = 730
BEST_NEW_MIN_SCORE = 6.0
POPULAR_DAYS = 30
PRAISED_MIN_RATING = 8
CRITICIZED_MAX_RATING = 4
FEATURED_DAYS = 7

score = case((Movie.reviews_count > 0, Movie.rating), else_=func.coalesce(Movie.tmdb_rating, 0))
effective_date = func.coalesce(Movie.release_date, func.make_date(Movie.year, 1, 1))


def best_new(db, today):
    since = today - timedelta(days=BEST_NEW_DAYS)
    stmt = (
        select(Movie)
        .where(effective_date.between(since, today), score >= BEST_NEW_MIN_SCORE)
        .order_by(score.desc(), Movie.reviews_count.desc(), Movie.id.desc())
        .limit(SECTION_SIZE)
    )
    return db.scalars(stmt).all()


def hidden_gems(db):
    stmt = (
        select(Movie)
        .where(Movie.section == "hidden_gem")
        .order_by(Movie.rating.desc(), Movie.id.desc())
        .limit(SECTION_SIZE)
    )
    return db.scalars(stmt).all()


def new_releases(db, today):
    stmt = (
        select(Movie)
        .where(effective_date <= today)
        .order_by(effective_date.desc(), Movie.id.desc())
        .limit(SECTION_SIZE)
    )
    return db.scalars(stmt).all()


def popular(db, now):
    since = now - timedelta(days=POPULAR_DAYS)
    viewers = func.count(WatchlistItem.id).label("viewers")
    stmt = (
        select(Movie, viewers)
        .join(WatchlistItem, WatchlistItem.movie_id == Movie.id)
        .where(WatchlistItem.created_at >= since)
        .group_by(Movie.id)
        .order_by(viewers.desc(), Movie.id.desc())
        .limit(SECTION_SIZE)
    )
    return [{"movie": movie, "viewers": count} for movie, count in db.execute(stmt).all()]


def _reviews(db, condition):
    stmt = (
        select(Review)
        .options(joinedload(Review.user), joinedload(Review.movie))
        .where(condition, Review.hidden_at.is_(None))
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(REVIEWS_SIZE)
    )
    return db.scalars(stmt).all()


def featured_reviews(db, now):
    stmt = (
        select(Review)
        .options(joinedload(Review.user), joinedload(Review.movie))
        .join(User, User.id == Review.user_id)
        .where(
            Review.created_at >= now - timedelta(days=FEATURED_DAYS),
            Review.hidden_at.is_(None),
            User.banned_at.is_(None),
            xp_service.trimmed_length(Review.text) >= LONG_REVIEW_CHARS,
            User.xp >= xp_for_level(PERKS["featured_reviews"]),
        )
        .order_by(User.xp.desc(), Review.created_at.desc())
        .limit(REVIEWS_SIZE)
    )
    return db.scalars(stmt).all()


def get_home(db):
    now = datetime.now(timezone.utc)
    today = date.today()
    best = best_new(db, today)
    gems = hidden_gems(db)
    fresh = new_releases(db, today)
    return {
        "pick": (best or gems or fresh or [None])[0],
        "best_new": best,
        "hidden_gems": gems,
        "new_releases": fresh,
        "popular": popular(db, now),
        "playlists": playlist_service.list_public(db, "popular", limit=8),
        "reviews": {
            "featured": featured_reviews(db, now),
            "praised": _reviews(db, Review.rating >= PRAISED_MIN_RATING),
            "criticized": _reviews(db, Review.rating <= CRITICIZED_MAX_RATING),
        },
    }
