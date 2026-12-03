from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict

from app.schemas.person import PersonOut
from app.schemas.watch import StudioOut


class EpisodeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    season: int
    number: int
    title: str
    air_date: Optional[date]


class SeriesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tmdb_id: Optional[int]
    title: str
    first_air_date: Optional[date]
    genre: str
    description: str
    poster_url: Optional[str]
    backdrop_url: Optional[str]
    status: str
    tmdb_rating: Optional[float]
    translations: dict = {}


class SeriesDetail(SeriesOut):
    episodes: list[EpisodeOut]


class SeriesSearchResult(BaseModel):
    tmdb_id: int
    title: str
    release_date: Optional[date]
    poster_url: Optional[str]
    series_id: Optional[int]


class TMDBSeriesImport(BaseModel):
    tmdb_id: int


class FollowsOut(BaseModel):
    people: list[PersonOut]
    series: list[SeriesOut]
    studios: list[StudioOut]


class SuggestedPerson(BaseModel):
    person: PersonOut
    watched_together: int


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: Literal[
        "level_up", "person_movie", "studio_dub", "episode", "playlist_like",
        "new_follower", "review_like", "review_comment", "premiere",
    ]
    title: str
    link: str
    created_at: datetime
    read_at: Optional[datetime]


class UnreadCountOut(BaseModel):
    unread: int


class JobResultOut(BaseModel):
    series_refreshed: int
    episodes_notified: int
    upcoming_imported: int = 0
    premieres_notified: int = 0
