"""Following other users, the friends feed, likes and comments on reviews."""
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import and_, func, literal, select, union_all
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import joinedload

from app import preferences
from app.models import DiaryEntry, Movie, Review, ReviewComment, ReviewLike, User, UserFollow
from app.models.user import ROLE_ADMIN
from app.services import notification_service

FEED_PAGE = 30


def _get_user(db, user_id):
    user = db.get(User, user_id)
    if user is None or user.banned_at is not None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def followers_count(db, user_id):
    return db.scalar(select(func.count(UserFollow.id)).where(UserFollow.followee_id == user_id))


def following_count(db, user_id):
    return db.scalar(select(func.count(UserFollow.id)).where(UserFollow.follower_id == user_id))


def is_following(db, follower_id, followee_id):
    return db.scalar(select(UserFollow.id).where(
        UserFollow.follower_id == follower_id, UserFollow.followee_id == followee_id
    )) is not None


def follow_user(db, me, user_id):
    if user_id == me.id:
        raise HTTPException(status_code=400, detail="You cannot follow yourself")
    target = _get_user(db, user_id)
    row = db.execute(
        insert(UserFollow).values(follower_id=me.id, followee_id=user_id)
        .on_conflict_do_nothing(constraint="uq_user_follows_pair").returning(UserFollow.id)
    ).scalar()
    if row is not None:
        notification_service.notify(
            db, [target.id], "new_follower", f"{me.username} started following you",
            f"user.html?id={me.id}", f"follow:{me.id}",
        )
    db.commit()
    return {"following": True, "followers_count": followers_count(db, user_id)}


def unfollow_user(db, me, user_id):
    _get_user(db, user_id)
    row = db.scalar(select(UserFollow).where(UserFollow.follower_id == me.id, UserFollow.followee_id == user_id))
    if row is not None:
        db.delete(row)
        db.commit()
    return {"following": False, "followers_count": followers_count(db, user_id)}


def _people(db, user_id, direction, viewer_id):
    if direction == "followers":
        stmt = select(User).join(UserFollow, UserFollow.follower_id == User.id).where(UserFollow.followee_id == user_id)
    else:
        stmt = select(User).join(UserFollow, UserFollow.followee_id == User.id).where(UserFollow.follower_id == user_id)
    users = db.scalars(stmt.where(User.banned_at.is_(None)).order_by(UserFollow.id.desc()).limit(500)).all()
    if viewer_id is None or not users:
        return [_brief(u) for u in users]
    ids = [u.id for u in users]
    you_follow = set(db.scalars(select(UserFollow.followee_id).where(
        UserFollow.follower_id == viewer_id, UserFollow.followee_id.in_(ids))).all())
    follows_you = set(db.scalars(select(UserFollow.follower_id).where(
        UserFollow.followee_id == viewer_id, UserFollow.follower_id.in_(ids))).all())
    return [_brief(u, you_follow=u.id in you_follow, follows_you=u.id in follows_you) for u in users]


def _brief(user, **extra):
    return {"id": user.id, "username": user.username, "avatar_url": user.avatar_url, "level": user.level, **extra}


def followers(db, user_id, viewer_id=None):
    _get_user(db, user_id)
    return _people(db, user_id, "followers", viewer_id)


def following(db, user_id, viewer_id=None):
    _get_user(db, user_id)
    return _people(db, user_id, "following", viewer_id)


def friend_ids(db, user_id):
    """Mutual follows: both people chose to follow each other."""
    theirs = select(UserFollow.follower_id).where(UserFollow.followee_id == user_id)
    return set(db.scalars(
        select(UserFollow.followee_id).where(UserFollow.follower_id == user_id, UserFollow.followee_id.in_(theirs))
    ).all())


def _shares_activity(db, user_ids):
    rows = db.execute(select(User.id, User.preferences).where(User.id.in_(user_ids))).all()
    return {uid for uid, prefs in rows if preferences.load(prefs).show_activity}


def feed(db, me, before=None, limit=FEED_PAGE):
    """Reviews and diary entries of the people I follow, newest first. `before` is an ISO timestamp cursor."""
    followee_ids = db.scalars(select(UserFollow.followee_id).where(UserFollow.follower_id == me.id)).all()
    if not followee_ids:
        return []
    sharing = list(_shares_activity(db, followee_ids))

    reviews = select(
        literal("review").label("kind"), Review.id.label("id"), Review.created_at.label("at")
    ).join(User, User.id == Review.user_id).where(
        Review.user_id.in_(followee_ids), Review.hidden_at.is_(None), User.banned_at.is_(None)
    )
    diary = select(
        literal("diary").label("kind"), DiaryEntry.id.label("id"), DiaryEntry.created_at.label("at")
    ).join(User, User.id == DiaryEntry.user_id).where(DiaryEntry.user_id.in_(sharing or [-1]), User.banned_at.is_(None))
    if before is not None:
        reviews = reviews.where(Review.created_at < before)
        diary = diary.where(DiaryEntry.created_at < before)
    merged = union_all(reviews, diary).subquery()
    rows = db.execute(select(merged.c.kind, merged.c.id).order_by(merged.c.at.desc(), merged.c.id.desc()).limit(limit)).all()

    review_ids = [i for k, i in rows if k == "review"]
    diary_ids = [i for k, i in rows if k == "diary"]
    review_map = {r.id: r for r in db.scalars(select(Review).options(joinedload(Review.user), joinedload(Review.movie))
                                               .where(Review.id.in_(review_ids or [-1]))).unique()}
    diary_map = {d.id: d for d in db.scalars(select(DiaryEntry).options(joinedload(DiaryEntry.movie))
                                              .where(DiaryEntry.id.in_(diary_ids or [-1]))).unique()}
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({d.user_id for d in diary_map.values()} or {-1})))}
    likes, comments = counts_for(db, review_ids)
    liked = set(db.scalars(select(ReviewLike.review_id).where(
        ReviewLike.user_id == me.id, ReviewLike.review_id.in_(review_ids or [-1]))).all())

    items = []
    for kind, item_id in rows:
        if kind == "review":
            r = review_map[item_id]
            items.append({
                "kind": "review", "id": r.id, "created_at": r.created_at, "user": r.user, "movie": r.movie,
                "rating": r.rating, "text": r.text, "has_spoiler": r.has_spoiler,
                "likes_count": likes.get(r.id, 0), "comments_count": comments.get(r.id, 0),
                "liked_by_me": r.id in liked,
            })
        else:
            d = diary_map[item_id]
            items.append({
                "kind": "diary", "id": d.id, "created_at": d.created_at, "user": users[d.user_id], "movie": d.movie,
                "rating": d.rating, "text": d.note, "rewatch": d.rewatch, "watched_on": d.watched_on,
            })
    return items


def suggested_users(db, me, limit=8):
    """People my follows follow, then the most active reviewers; never me or someone I already follow."""
    mine = select(UserFollow.followee_id).where(UserFollow.follower_id == me.id)
    score = func.count(UserFollow.id).label("score")
    via_friends = db.execute(
        select(User, score).join(UserFollow, UserFollow.followee_id == User.id)
        .where(UserFollow.follower_id.in_(mine), User.id != me.id, User.id.not_in(mine), User.banned_at.is_(None))
        .group_by(User.id).order_by(score.desc(), User.xp.desc()).limit(limit)
    ).all()
    picked = [u for u, _ in via_friends]
    if len(picked) < limit:
        taken = [u.id for u in picked] + [me.id]
        reviews = func.count(Review.id).label("reviews")
        active = db.scalars(
            select(User).outerjoin(Review, Review.user_id == User.id)
            .where(User.id.not_in(taken), User.id.not_in(mine), User.banned_at.is_(None))
            .group_by(User.id).order_by(reviews.desc(), User.xp.desc()).limit(limit - len(picked))
        ).all()
        picked += active
    return [_brief(u) for u in picked]


# ---------- review likes & comments ----------

def counts_for(db, review_ids):
    if not review_ids:
        return {}, {}
    likes = dict(db.execute(select(ReviewLike.review_id, func.count(ReviewLike.id))
                            .where(ReviewLike.review_id.in_(review_ids)).group_by(ReviewLike.review_id)).all())
    comments = dict(db.execute(select(ReviewComment.review_id, func.count(ReviewComment.id))
                               .where(ReviewComment.review_id.in_(review_ids), ReviewComment.hidden_at.is_(None))
                               .group_by(ReviewComment.review_id)).all())
    return likes, comments


def annotate_reviews(db, reviews, viewer_id=None):
    """Attach likes_count / comments_count / liked_by_me to Review objects for ReviewOut."""
    ids = [r.id for r in reviews]
    likes, comments = counts_for(db, ids)
    mine = set()
    if viewer_id is not None and ids:
        mine = set(db.scalars(select(ReviewLike.review_id).where(ReviewLike.user_id == viewer_id, ReviewLike.review_id.in_(ids))).all())
    for r in reviews:
        r.likes_count = likes.get(r.id, 0)
        r.comments_count = comments.get(r.id, 0)
        r.liked_by_me = r.id in mine
    return reviews


def _visible_review(db, review_id):
    review = db.get(Review, review_id)
    if review is None or review.hidden_at is not None:
        raise HTTPException(status_code=404, detail="Review not found")
    return review


def _like_count(db, review_id):
    return db.scalar(select(func.count(ReviewLike.id)).where(ReviewLike.review_id == review_id))


def like_review(db, me, review_id):
    review = _visible_review(db, review_id)
    if review.user_id == me.id:
        raise HTTPException(status_code=400, detail="You cannot like your own review")
    like_id = db.execute(
        insert(ReviewLike).values(review_id=review_id, user_id=me.id)
        .on_conflict_do_nothing(constraint="uq_review_likes_pair").returning(ReviewLike.id)
    ).scalar()
    if like_id is not None:
        notification_service.notify(
            db, [review.user_id], "review_like", f"{me.username} liked your review of {review.movie.title}",
            f"movie.html?id={review.movie_id}#review-{review.id}", f"review_like:{review.id}:{me.id}",
        )
    db.commit()
    return {"liked": True, "likes_count": _like_count(db, review_id)}


def unlike_review(db, me, review_id):
    _visible_review(db, review_id)
    row = db.scalar(select(ReviewLike).where(ReviewLike.review_id == review_id, ReviewLike.user_id == me.id))
    if row is not None:
        db.delete(row)
        db.commit()
    return {"liked": False, "likes_count": _like_count(db, review_id)}


def list_comments(db, review_id):
    _visible_review(db, review_id)
    return db.scalars(
        select(ReviewComment).options(joinedload(ReviewComment.user)).join(User, User.id == ReviewComment.user_id)
        .where(ReviewComment.review_id == review_id, ReviewComment.hidden_at.is_(None), User.banned_at.is_(None))
        .order_by(ReviewComment.id)
    ).all()


COMMENT_COOLDOWN_SECONDS = 10


def add_comment(db, me, review_id, data):
    review = _visible_review(db, review_id)
    last = db.scalar(select(func.max(ReviewComment.created_at)).where(ReviewComment.user_id == me.id))
    if last is not None and (datetime.now(last.tzinfo) - last).total_seconds() < COMMENT_COOLDOWN_SECONDS:
        raise HTTPException(status_code=429, detail="You are commenting too fast. Wait a few seconds.")
    comment = ReviewComment(review_id=review_id, user_id=me.id, text=data.text)
    db.add(comment)
    db.flush()
    if review.user_id != me.id:
        notification_service.notify(
            db, [review.user_id], "review_comment", f"{me.username} commented on your review of {review.movie.title}",
            f"movie.html?id={review.movie_id}#review-{review.id}", f"review_comment:{comment.id}",
        )
    db.commit()
    db.refresh(comment)
    return comment


def delete_comment(db, me, comment_id):
    comment = db.get(ReviewComment, comment_id)
    if comment is None:
        raise HTTPException(status_code=404, detail="Comment not found")
    review_author = db.scalar(select(Review.user_id).where(Review.id == comment.review_id))
    if me.id not in (comment.user_id, review_author) and me.role != ROLE_ADMIN:
        raise HTTPException(status_code=403, detail="You can only delete your own comments")
    db.delete(comment)
    db.commit()
