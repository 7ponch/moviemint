from datetime import date
from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.movie import MovieOut


class TMDBMovieImport(BaseModel):
    tmdb_id: int = Field(gt=0)


class TMDBListImport(BaseModel):
    name: Literal["popular", "now_playing", "upcoming", "top_rated"]
    pages: int = Field(default=1, ge=1, le=5)


class TMDBImportFailure(BaseModel):
    tmdb_id: Optional[int]
    page: int
    detail: str


class TMDBListImportOut(BaseModel):
    imported: list[MovieOut]
    failed: list[TMDBImportFailure]


class TMDBSearchResult(BaseModel):
    tmdb_id: int
    title: str
    release_date: Optional[date]
    poster_url: Optional[str]
    movie_id: Optional[int]
