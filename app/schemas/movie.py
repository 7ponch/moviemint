from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class MovieBase(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    year: int = Field(ge=1888, le=2100)
    genre: str = Field(min_length=1, max_length=50)
    description: str = Field(default="", max_length=1000)
    poster_url: Optional[str] = None
    trailer_url: Optional[str] = None
    section: Literal["mainstream", "hidden_gem"] = "mainstream"
    release_date: Optional[date] = None
    free_stream_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^https?://\S+$")
    backdrop_url: Optional[str] = None


HTTP_URL = r"^https?://\S+$"
HTTP_URL_OR_EMPTY = r"^(https?://\S+)?$"


class MovieCreate(MovieBase):
    poster_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL)
    trailer_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL)
    backdrop_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL)

    @model_validator(mode="after")
    def year_matches_release_date(self):
        if self.release_date is not None and self.release_date.year != self.year:
            raise ValueError("year must match release_date")
        return self


class MovieUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=100)
    year: Optional[int] = Field(default=None, ge=1888, le=2100)
    genre: Optional[str] = Field(default=None, min_length=1, max_length=50)
    description: Optional[str] = Field(default=None, max_length=1000)
    poster_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL_OR_EMPTY)
    trailer_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL_OR_EMPTY)
    backdrop_url: Optional[str] = Field(default=None, max_length=1000, pattern=HTTP_URL_OR_EMPTY)
    section: Optional[Literal["mainstream", "hidden_gem"]] = None
    release_date: Optional[date] = None
    free_stream_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https?://\S+)?$")


class MovieOut(MovieBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    rating: float
    reviews_count: int
    tmdb_id: Optional[int]
    tmdb_rating: Optional[float]
    scene_urls: list[str] = []
    runtime: Optional[int] = None
    collection_id: Optional[int] = None
    translations: dict = {}
    created_at: datetime
