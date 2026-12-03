from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.level import LevelOut


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    email: str
    role: str
    avatar_url: Optional[str]
    created_at: datetime
    level: LevelOut


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    role: str
    avatar_url: Optional[str]
    created_at: datetime
    level: LevelOut


class UserStats(BaseModel):
    watched_count: int
    planned_count: int
    reviews_count: int


class UserProfileOut(UserPublic):
    stats: UserStats
    followers_count: int = 0
    following_count: int = 0
    is_following: bool = False
    follows_you: bool = False


class UserUpdate(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_]+$")
    email: Optional[EmailStr] = None
    avatar_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https?://\S+)?$")
