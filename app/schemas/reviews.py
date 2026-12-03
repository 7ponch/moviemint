from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.level import LevelOut


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=10)
    text: str = Field(default="", max_length=1000)
    has_spoiler: bool = False


class ReviewUpdate(BaseModel):
    rating: Optional[int] = Field(default=None, ge=1, le=10)
    text: Optional[str] = Field(default=None, max_length=1000)
    has_spoiler: Optional[bool] = None


class ReviewAuthor(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    avatar_url: Optional[str]
    level: LevelOut


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    movie_id: int
    rating: int
    text: str
    has_spoiler: bool = False
    likes_count: int = 0
    comments_count: int = 0
    liked_by_me: bool = False
    created_at: datetime
    author: ReviewAuthor = Field(validation_alias="user")
