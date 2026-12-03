from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field

from app.preferences import Accent
from app.schemas.movie import MovieOut
from app.schemas.reviews import ReviewAuthor


class PlaylistCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=1000)
    is_public: bool = True
    color: Accent = "periwinkle"


class PlaylistUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1000)
    is_public: Optional[bool] = None
    color: Optional[Accent] = None


class PlaylistItemCreate(BaseModel):
    movie_id: int = Field(gt=0)
    note: str = Field(default="", max_length=300)


class PlaylistItemUpdate(BaseModel):
    note: Optional[str] = Field(default=None, max_length=300)
    position: Optional[int] = Field(default=None, ge=0)


class PlaylistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    position: int
    note: str
    added_at: datetime
    movie: MovieOut


class PlaylistSummary(BaseModel):
    id: int
    title: str
    description: str
    is_public: bool
    color: str
    likes_count: int
    items_count: int
    posters: list[str]
    created_at: datetime
    owner: ReviewAuthor


class PlaylistDetail(PlaylistSummary):
    liked_by_me: bool
    items: list[PlaylistItemOut]
