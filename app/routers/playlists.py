from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query

from app.database import get_db
from app.dependencies import get_current_user, get_optional_user
from app.schemas.playlist import (
    PlaylistCreate,
    PlaylistDetail,
    PlaylistItemCreate,
    PlaylistItemUpdate,
    PlaylistSummary,
    PlaylistUpdate,
)
from app.services import movie_service, playlist_service, user_service

router = APIRouter(tags=["playlists"])


@router.get("/playlists", response_model=list[PlaylistSummary])
def list_playlists(
    sort: Literal["popular", "new"] = "popular",
    q: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db=Depends(get_db),
):
    return playlist_service.list_public(db, sort, q, limit, offset)


@router.post("/playlists", response_model=PlaylistDetail, status_code=201)
def create_playlist(data: PlaylistCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.create(db, current_user, data)


@router.get("/me/playlists", response_model=list[PlaylistSummary])
def my_playlists(current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.list_for_user(db, current_user.id, include_private=True)


@router.get("/users/{user_id}/playlists", response_model=list[PlaylistSummary])
def user_playlists(user_id: int, db=Depends(get_db)):
    user_service.get_user(db, user_id)
    return playlist_service.list_for_user(db, user_id, include_private=False)


@router.get("/movies/{movie_id}/playlists", response_model=list[PlaylistSummary])
def movie_playlists(movie_id: int, db=Depends(get_db)):
    movie_service.get_movie(db, movie_id)
    return playlist_service.with_movie(db, movie_id)


@router.get("/playlists/{playlist_id}", response_model=PlaylistDetail)
def get_playlist(playlist_id: int, current_user=Depends(get_optional_user), db=Depends(get_db)):
    return playlist_service.detail(db, playlist_id, current_user)


@router.patch("/playlists/{playlist_id}", response_model=PlaylistDetail)
def update_playlist(playlist_id: int, data: PlaylistUpdate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.update(db, playlist_id, current_user, data)


@router.delete("/playlists/{playlist_id}", status_code=204)
def delete_playlist(playlist_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    playlist_service.delete(db, playlist_id, current_user)


@router.post("/playlists/{playlist_id}/items", response_model=PlaylistDetail, status_code=201)
def add_item(playlist_id: int, data: PlaylistItemCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.add_item(db, playlist_id, current_user, data)


@router.patch("/playlists/{playlist_id}/items/{movie_id}", response_model=PlaylistDetail)
def update_item(
    playlist_id: int, movie_id: int, data: PlaylistItemUpdate,
    current_user=Depends(get_current_user), db=Depends(get_db),
):
    return playlist_service.update_item(db, playlist_id, movie_id, current_user, data)


@router.delete("/playlists/{playlist_id}/items/{movie_id}", response_model=PlaylistDetail)
def remove_item(playlist_id: int, movie_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.remove_item(db, playlist_id, movie_id, current_user)


@router.put("/playlists/{playlist_id}/like", response_model=PlaylistDetail)
def like_playlist(playlist_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return playlist_service.like(db, playlist_id, current_user)


@router.delete("/playlists/{playlist_id}/like", status_code=204)
def unlike_playlist(playlist_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    playlist_service.unlike(db, playlist_id, current_user)
