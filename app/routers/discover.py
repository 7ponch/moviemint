from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.database import get_db
from app.dependencies import get_current_user
from app.schemas.discover import GenreOut, RecommendationOut, SearchOut, TrendingOut, WatchersOut
from app.services import discover_service

router = APIRouter(tags=["discover"])


@router.get("/genres", response_model=list[GenreOut])
def genres(db=Depends(get_db)):
    return discover_service.genres(db)


@router.get("/movies/trending", response_model=list[TrendingOut])
def trending(
    days: int = Query(default=7, ge=1, le=365),
    genre: Optional[str] = Query(default=None, max_length=50),
    limit: int = Query(default=12, ge=1, le=50),
    db=Depends(get_db),
):
    return discover_service.trending(db, days, genre, limit)


@router.get("/movies/watching", response_model=list[WatchersOut])
def watching(ids: str = Query(max_length=1000, description="Comma-separated movie ids"), db=Depends(get_db)):
    try:
        movie_ids = [int(x) for x in ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(status_code=422, detail="ids must be comma-separated integers")
    if any(i <= 0 for i in movie_ids):
        raise HTTPException(status_code=422, detail="ids must be positive")
    return discover_service.watchers(db, movie_ids)


@router.get("/search", response_model=SearchOut)
def search(q: str = Query(min_length=1, max_length=100), db=Depends(get_db)):
    return discover_service.search(db, q)


@router.get("/me/recommendations", response_model=list[RecommendationOut])
def recommendations(
    limit: int = Query(default=20, ge=1, le=50),
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    return discover_service.recommendations(db, current_user, limit)
