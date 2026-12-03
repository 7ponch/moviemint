from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

from app.preferences import Preferences
from app.schemas.movie import MovieOut
from app.schemas.person import PersonOut
from app.schemas.playlist import PlaylistSummary
from app.schemas.reviews import ReviewAuthor
from app.schemas.series import SeriesOut
from app.schemas.watch import StudioOut


class GenreOut(BaseModel):
    name: str
    count: int


class TrendingOut(BaseModel):
    movie: MovieOut
    viewers: int


class RecommendationOut(BaseModel):
    movie: MovieOut
    reason: str


class WatchersOut(BaseModel):
    movie_id: int
    count: int
    users: list[ReviewAuthor]


class SearchOut(BaseModel):
    movies: list[MovieOut]
    users: list[ReviewAuthor] = []
    series: list[SeriesOut]
    people: list[PersonOut]
    studios: list[StudioOut]
    playlists: list[PlaylistSummary]


class SettingsOut(Preferences):
    pass


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=100)

    @field_validator("new_password")
    @classmethod
    def password_rules(cls, value):
        if not any(ch.isdigit() for ch in value):
            raise ValueError("Password must contain at least one digit")
        if len(value.encode()) > 72:
            raise ValueError("Password must be at most 72 bytes")
        return value
