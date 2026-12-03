from fastapi import HTTPException
from sqlalchemy import select, update as sql_update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload

from app.levels import PERKS, has_perk
from app.models import Movie, Playlist, PlaylistItem, PlaylistLike
from app.models.user import ROLE_ADMIN
from app.services import notification_service, xp_service
from app.services.common import commit_or_409

MAX_ITEMS = 100
PREVIEW_POSTERS = 4


def summary(playlist):
    return {
        "id": playlist.id,
        "title": playlist.title,
        "description": playlist.description,
        "is_public": playlist.is_public,
        "color": playlist.color,
        "likes_count": playlist.likes_count,
        "items_count": len(playlist.items),
        "posters": [i.movie.poster_url for i in playlist.items if i.movie.poster_url][:PREVIEW_POSTERS],
        "created_at": playlist.created_at,
        "owner": playlist.owner,
    }


def _with_relations(stmt):
    return stmt.options(
        joinedload(Playlist.owner),
        selectinload(Playlist.items).joinedload(PlaylistItem.movie),
    ).execution_options(populate_existing=True)


def _load(db, playlist_id):
    playlist = db.scalar(_with_relations(select(Playlist).where(Playlist.id == playlist_id)))
    if playlist is None:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return playlist


def _visible(db, playlist_id, user):
    playlist = _load(db, playlist_id)
    if not playlist.is_public and (user is None or user.id != playlist.owner_id):
        raise HTTPException(status_code=404, detail="Playlist not found")
    return playlist


def _owned(db, playlist_id, user):
    playlist = _visible(db, playlist_id, user)
    if playlist.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the owner can change this playlist")
    return playlist


def detail(db, playlist_id, user):
    playlist = _visible(db, playlist_id, user)
    liked = user is not None and db.scalar(select(PlaylistLike.id).where(
        PlaylistLike.playlist_id == playlist_id, PlaylistLike.user_id == user.id
    )) is not None
    return {**summary(playlist), "liked_by_me": liked, "items": playlist.items}


def _summaries(db, stmt):
    return [summary(p) for p in db.scalars(_with_relations(stmt)).unique().all()]


def list_public(db, sort="popular", q=None, limit=20, offset=0):
    stmt = select(Playlist).where(Playlist.is_public.is_(True))
    if q:
        stmt = stmt.where(Playlist.title.icontains(q, autoescape=True))
    order = (Playlist.likes_count.desc(), Playlist.id.desc()) if sort == "popular" else (Playlist.id.desc(),)
    return _summaries(db, stmt.order_by(*order).limit(limit).offset(offset))


def list_for_user(db, owner_id, include_private):
    stmt = select(Playlist).where(Playlist.owner_id == owner_id)
    if not include_private:
        stmt = stmt.where(Playlist.is_public.is_(True))
    return _summaries(db, stmt.order_by(Playlist.id.desc()))


def with_movie(db, movie_id, limit=10):
    stmt = (
        select(Playlist)
        .join(PlaylistItem, PlaylistItem.playlist_id == Playlist.id)
        .where(PlaylistItem.movie_id == movie_id, Playlist.is_public.is_(True))
        .order_by(Playlist.likes_count.desc(), Playlist.id.desc())
        .limit(limit)
    )
    return _summaries(db, stmt)


def create(db, user, data):
    if not has_perk(user, "playlists"):
        raise HTTPException(status_code=403, detail=f"Playlists unlock at level {PERKS['playlists']}")
    playlist = Playlist(owner_id=user.id, **data.model_dump())
    db.add(playlist)
    db.commit()
    return detail(db, playlist.id, user)


def update(db, playlist_id, user, data):
    playlist = _owned(db, playlist_id, user)
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(playlist, field, value)
    db.commit()
    return detail(db, playlist_id, user)


def delete(db, playlist_id, user):
    playlist = _load(db, playlist_id)
    if playlist.owner_id != user.id and user.role != ROLE_ADMIN:
        if not playlist.is_public:
            raise HTTPException(status_code=404, detail="Playlist not found")
        raise HTTPException(status_code=403, detail="Only the owner can delete this playlist")
    db.delete(playlist)
    db.commit()


def add_item(db, playlist_id, user, data):
    playlist = _owned(db, playlist_id, user)
    if db.get(Movie, data.movie_id) is None:
        raise HTTPException(status_code=404, detail="Movie not found")
    if any(i.movie_id == data.movie_id for i in playlist.items):
        raise HTTPException(status_code=409, detail="Movie is already in this playlist")
    if len(playlist.items) >= MAX_ITEMS:
        raise HTTPException(status_code=400, detail=f"A playlist can hold at most {MAX_ITEMS} movies")
    _renumber(playlist.items)
    db.add(PlaylistItem(playlist_id=playlist_id, movie_id=data.movie_id, position=len(playlist.items), note=data.note))
    commit_or_409(db, "Movie is already in this playlist")
    return detail(db, playlist_id, user)


def _renumber(items):
    for index, item in enumerate(items):
        item.position = index


def update_item(db, playlist_id, movie_id, user, data):
    playlist = _owned(db, playlist_id, user)
    items = list(playlist.items)
    item = next((i for i in items if i.movie_id == movie_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Movie is not in this playlist")
    if data.note is not None:
        item.note = data.note
    if data.position is not None:
        items.remove(item)
        items.insert(min(data.position, len(items)), item)
        _renumber(items)
    db.commit()
    return detail(db, playlist_id, user)


def remove_item(db, playlist_id, movie_id, user):
    playlist = _owned(db, playlist_id, user)
    item = next((i for i in playlist.items if i.movie_id == movie_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Movie is not in this playlist")
    remaining = [i for i in playlist.items if i is not item]
    db.delete(item)
    _renumber(remaining)
    db.commit()
    return detail(db, playlist_id, user)


def _bump_likes(db, playlist_id, delta):
    db.execute(
        sql_update(Playlist).where(Playlist.id == playlist_id).values(likes_count=Playlist.likes_count + delta),
        execution_options={"synchronize_session": "fetch"},
    )


def like(db, playlist_id, user):
    playlist = _visible(db, playlist_id, user)
    if playlist.owner_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot like your own playlist")
    exists = db.scalar(select(PlaylistLike.id).where(
        PlaylistLike.playlist_id == playlist_id, PlaylistLike.user_id == user.id
    ))
    if exists is None:
        like_row = PlaylistLike(playlist_id=playlist_id, user_id=user.id)
        db.add(like_row)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            return detail(db, playlist_id, user)
        _bump_likes(db, playlist_id, 1)
        xp_service.award(db, playlist.owner_id, "playlist_like", like_row.id, xp_service.amount_for("playlist_like"))
        notification_service.on_playlist_liked(db, playlist, user, like_row.id)
        commit_or_409(db, "Already liked")
    return detail(db, playlist_id, user)


def unlike(db, playlist_id, user):
    playlist = _load(db, playlist_id)
    like_row = db.scalar(select(PlaylistLike).where(
        PlaylistLike.playlist_id == playlist_id, PlaylistLike.user_id == user.id
    ))
    if like_row is None:
        _visible(db, playlist_id, user)
        return
    xp_service.revoke(db, playlist.owner_id, "playlist_like", like_row.id)
    db.delete(like_row)
    db.flush()
    _bump_likes(db, playlist_id, -1)
    db.commit()
