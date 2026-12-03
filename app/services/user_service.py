from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import Playlist, PlaylistLike, Review, User, WatchlistItem
from app import preferences
from app.levels import PERKS, has_perk
from app.security import create_access_token, hash_password, verify_password
from app.services import movie_service
from app.services.common import commit_or_409


def get_user(db, user_id):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def get_profile(db, user_id, viewer=None):
    from app.services import community_service
    user = get_user(db, user_id)
    status_counts = dict(
        db.execute(
            select(WatchlistItem.status, func.count(WatchlistItem.id))
            .where(WatchlistItem.user_id == user_id)
            .group_by(WatchlistItem.status)
        ).all()
    )
    reviews_count = db.scalar(select(func.count(Review.id)).where(Review.user_id == user_id))
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "avatar_url": user.avatar_url,
        "created_at": user.created_at,
        "level": user.level,
        "stats": {
            "watched_count": status_counts.get("watched", 0),
            "planned_count": status_counts.get("planned", 0),
            "reviews_count": reviews_count,
        },
        "followers_count": community_service.followers_count(db, user_id),
        "following_count": community_service.following_count(db, user_id),
        "is_following": bool(viewer) and community_service.is_following(db, viewer.id, user_id),
        "follows_you": bool(viewer) and community_service.is_following(db, user_id, viewer.id),
    }


def get_settings(user):
    return preferences.load(user.preferences)


def update_settings(db, user, data):
    merged = preferences.merge(user.preferences, data)
    user.preferences = merged.model_dump()
    db.commit()
    return merged


def change_password(db, user, data):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if data.current_password == data.new_password:
        raise HTTPException(status_code=400, detail="New password must be different")
    user.password_hash = hash_password(data.new_password)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer"}


def leaderboard(db, limit):
    return db.scalars(select(User).order_by(User.xp.desc(), User.id).limit(limit)).all()


def update_user(db, user_id, data):
    user = get_user(db, user_id)
    changes = {k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None}
    if changes.get("avatar_url") == "":
        changes["avatar_url"] = None
    elif changes.get("avatar_url") and not has_perk(user, "avatar"):
        raise HTTPException(status_code=403, detail=f"Avatars unlock at level {PERKS['avatar']}")
    if "username" in changes:
        taken = db.scalar(
            select(User.id).where(func.lower(User.username) == changes["username"].lower(), User.id != user_id)
        )
        if taken is not None:
            raise HTTPException(status_code=409, detail="Username already taken")
    if "email" in changes:
        changes["email"] = str(changes["email"])
        taken = db.scalar(
            select(User.id).where(func.lower(User.email) == changes["email"].lower(), User.id != user_id)
        )
        if taken is not None:
            raise HTTPException(status_code=409, detail="Email already registered")
    for field, value in changes.items():
        setattr(user, field, value)
    commit_or_409(db, "Username or email already in use")
    return user


def delete_user(db, user_id):
    user = get_user(db, user_id)
    affected_movies = db.scalars(select(Review.movie_id).where(Review.user_id == user_id).distinct()).all()
    liked_playlists = db.scalars(select(PlaylistLike.playlist_id).where(PlaylistLike.user_id == user_id)).all()
    db.delete(user)
    db.flush()
    for movie_id in affected_movies:
        movie_service.recalculate_rating(db, movie_id)
    for playlist in db.scalars(select(Playlist).where(Playlist.id.in_(liked_playlists))).all():
        playlist.likes_count = db.scalar(
            select(func.count(PlaylistLike.id)).where(PlaylistLike.playlist_id == playlist.id)
        )
    db.commit()
