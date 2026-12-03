from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.level import LevelOut


class AdminUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    email: str
    role: str
    avatar_url: Optional[str]
    created_at: datetime
    level: LevelOut
    banned_at: Optional[datetime]
    ban_reason: Optional[str]
    last_login_at: Optional[datetime] = None
    last_login_ip: Optional[str] = None
    failed_24h: int = 0
    reviews_count: int = 0


class AdminUserPage(BaseModel):
    items: list[AdminUserOut]
    total: int
    page: int
    page_size: int


class RoleChange(BaseModel):
    role: Literal["user", "admin"]


class BanRequest(BaseModel):
    reason: str = Field(default="", max_length=300)


class SecurityEventOut(BaseModel):
    id: int
    kind: str
    user_id: Optional[int]
    actor_id: Optional[int]
    actor_username: Optional[str] = None
    username: Optional[str]
    ip: Optional[str]
    user_agent: Optional[str]
    detail: dict
    created_at: datetime


class SecurityEventPage(BaseModel):
    items: list[SecurityEventOut]
    total: int
    page: int
    page_size: int


class DailyActivity(BaseModel):
    day: date
    logins: int
    failed: int


class SecurityOverview(BaseModel):
    users: int
    admins: int
    banned: int
    new_users_7d: int
    logins_24h: int
    failed_24h: int
    locked_now: int
    blocked_24h: int
    daily: list[DailyActivity]


class LockoutOut(BaseModel):
    kind: Literal["username", "ip"]
    value: str
    failures: int
    retry_after: int


class UnlockRequest(BaseModel):
    kind: Literal["username", "ip"]
    value: str = Field(min_length=1, max_length=100)
