from typing import Literal, Optional
from fastapi import APIRouter, Depends, Query
from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas.movie import MovieCreate, MovieUpdate, MovieOut
from app.services import movie_service

router = APIRouter(prefix="/movies", tags=["movies"])


@router.get("", response_model=list[MovieOut])
def list_movies(
    genre: Optional[str] = None,
    q: Optional[str] = None,
    section: Optional[Literal["mainstream", "hidden_gem"]] = None,
    sort: Literal["new", "rating", "year", "title"] = "new",
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db=Depends(get_db),
):
    return movie_service.list_movies(db, genre, q, section, sort, limit, offset)


@router.get("/random", response_model=MovieOut)
def random_movie(genre: Optional[str] = None, current_user=Depends(get_current_user), db=Depends(get_db)):
    return movie_service.get_random_movie(db, current_user.id, genre)


@router.get("/{movie_id}", response_model=MovieOut)
def get_movie(movie_id: int, db=Depends(get_db)):
    return movie_service.get_movie(db, movie_id)


@router.post("", response_model=MovieOut, status_code=201, dependencies=[Depends(require_admin)])
def create_movie(data: MovieCreate, db=Depends(get_db)):
    return movie_service.create_movie(db, data)


@router.patch("/{movie_id}", response_model=MovieOut, dependencies=[Depends(require_admin)])
def update_movie(movie_id: int, data: MovieUpdate, db=Depends(get_db)):
    return movie_service.update_movie(db, movie_id, data)


@router.delete("/{movie_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_movie(movie_id: int, db=Depends(get_db)):
    movie_service.delete_movie(db, movie_id)
