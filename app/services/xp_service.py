from datetime import date

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.levels import HIDDEN_GEM_MULTIPLIER, LONG_REVIEW_CHARS, XP_RULES, level_for_xp, rank_for_level
from app.models import User, XPEvent
from app.services import notification_service

WHITESPACE = " \t\n\r\f\v"


def trimmed_length(column):
    """SQL length of text with the same whitespace trimmed as is_long_review()."""
    return func.length(func.regexp_replace(column, r"^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$", "", "g"))


def _add_xp(db, user_id, delta):
    new_xp = db.execute(
        update(User).where(User.id == user_id).values(xp=User.xp + delta).returning(User.xp),
        execution_options={"synchronize_session": "fetch"},
    ).scalar_one()
    old_level, new_level = level_for_xp(new_xp - delta), level_for_xp(new_xp)
    if new_level > old_level:
        notification_service.on_level_up(db, user_id, new_level, rank_for_level(new_level))


def amount_for(kind, movie=None):
    base = XP_RULES[kind]
    if movie is not None and movie.section == "hidden_gem":
        return int(base * HIDDEN_GEM_MULTIPLIER)
    return base


def award(db, user_id, kind, ref_id, amount):
    exists = db.scalar(select(XPEvent.id).where(
        XPEvent.user_id == user_id, XPEvent.kind == kind, XPEvent.ref_id == ref_id
    ))
    if exists is not None:
        return False
    db.add(XPEvent(user_id=user_id, kind=kind, ref_id=ref_id, amount=amount))
    db.flush()
    _add_xp(db, user_id, amount)
    return True


def revoke(db, user_id, kind, ref_id):
    event = db.scalar(select(XPEvent).where(
        XPEvent.user_id == user_id, XPEvent.kind == kind, XPEvent.ref_id == ref_id
    ))
    if event is None:
        return False
    db.delete(event)
    db.flush()
    _add_xp(db, user_id, -event.amount)
    return True


def is_long_review(text):
    return len((text or "").strip(WHITESPACE)) >= LONG_REVIEW_CHARS


def on_watched(db, user_id, movie):
    award(db, user_id, "watched", movie.id, amount_for("watched", movie))


def on_unwatched(db, user_id, movie_id):
    revoke(db, user_id, "watched", movie_id)


def on_review_created(db, review, movie, was_first):
    award(db, review.user_id, "review", movie.id, amount_for("review", movie))
    if is_long_review(review.text):
        award(db, review.user_id, "long_review", movie.id, amount_for("long_review", movie))
    if was_first:
        award(db, review.user_id, "first_review", movie.id, amount_for("first_review", movie))


def on_review_edited(db, review, movie):
    if is_long_review(review.text):
        award(db, review.user_id, "long_review", movie.id, amount_for("long_review", movie))
    else:
        revoke(db, review.user_id, "long_review", movie.id)


def on_review_deleted(db, user_id, movie_id):
    for kind in ("review", "long_review", "first_review"):
        revoke(db, user_id, kind, movie_id)


def on_daily_visit(db, user):
    try:
        if award(db, user.id, "daily", date.today().toordinal(), XP_RULES["daily"]):
            db.commit()
    except IntegrityError:
        db.rollback()
        db.refresh(user)


def history(db, user_id, limit=50):
    return db.scalars(
        select(XPEvent).where(XPEvent.user_id == user_id).order_by(XPEvent.id.desc()).limit(limit)
    ).all()
