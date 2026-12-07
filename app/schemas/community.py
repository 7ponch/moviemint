from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.level import LevelOut
from app.schemas.movie import MovieOut


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    avatar_url: Optional[str]
    level: LevelOut


class FollowState(BaseModel):
    following: bool
    followers_count: int


class FollowUserOut(UserBrief):
    follows_you: bool = False
    you_follow: bool = False


class MovieBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    year: int
    genre: str
    poster_url: Optional[str]
    backdrop_url: Optional[str] = None
    translations: dict = {}


class FeedItem(BaseModel):
    kind: Literal["review", "diary"]
    id: int
    created_at: datetime
    user: UserBrief
    movie: MovieBrief
    rating: Optional[int] = None
    text: str = ""
    has_spoiler: bool = False
    rewatch: bool = False
    watched_on: Optional[date] = None
    likes_count: int = 0
    comments_count: int = 0
    liked_by_me: bool = False


# ---------- comments & likes ----------

def _strip(value):
    return value.strip() if isinstance(value, str) else value


class CommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=500)

    _strip = field_validator("text", mode="before")(_strip)


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    review_id: int
    text: str
    created_at: datetime
    author: UserBrief = Field(validation_alias="user")


class LikeState(BaseModel):
    liked: bool
    likes_count: int


# ---------- reports ----------

REPORT_REASONS = ("spam", "abuse", "spoiler", "hate", "other")


class ReportCreate(BaseModel):
    target_kind: Literal["review", "comment", "user"]
    target_id: int = Field(ge=1)
    reason: Literal["spam", "abuse", "spoiler", "hate", "other"]
    note: str = Field(default="", max_length=300)

    _strip = field_validator("note", mode="before")(_strip)


class ReportTarget(BaseModel):
    """What the moderator needs to judge a report without opening another page."""
    exists: bool
    hidden: bool = False
    text: str = ""
    author: Optional[UserBrief] = None
    movie: Optional[MovieBrief] = None
    review_id: Optional[int] = None
    rating: Optional[int] = None
    has_spoiler: bool = False


class ReportOut(BaseModel):
    id: int
    target_kind: str
    target_id: int
    reasons: dict[str, int]
    notes: list[str]
    reporters: int
    status: str
    action: Optional[str]
    created_at: datetime
    resolved_at: Optional[datetime]
    resolved_by_username: Optional[str]
    target: ReportTarget


class ReportPage(BaseModel):
    items: list[ReportOut]
    total: int
    open: int
    page: int
    pages: int


class ReportResolve(BaseModel):
    action: Literal["dismiss", "hide", "unhide", "delete", "mark_spoiler", "ban"]
    reason: str = Field(default="", max_length=300)


# ---------- diary ----------

class DiaryCreate(BaseModel):
    movie_id: int = Field(ge=1)
    watched_on: Optional[date] = None
    rating: Optional[int] = Field(default=None, ge=1, le=10)
    rewatch: Optional[bool] = None
    note: str = Field(default="", max_length=500)

    _strip = field_validator("note", mode="before")(_strip)


class DiaryUpdate(BaseModel):
    watched_on: Optional[date] = None
    rating: Optional[int] = Field(default=None, ge=1, le=10)
    clear_rating: bool = False
    rewatch: Optional[bool] = None
    note: Optional[str] = Field(default=None, max_length=500)

    _strip = field_validator("note", mode="before")(_strip)


class DiaryEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    movie_id: int
    watched_on: date
    rating: Optional[int]
    rewatch: bool
    note: str
    created_at: datetime
    movie: MovieBrief


class DiaryStats(BaseModel):
    entries: int
    films: int
    rewatches: int
    minutes: int
    average_rating: Optional[float]
    by_month: list[int]


class DiaryOut(BaseModel):
    year: Optional[int]
    years: list[int]
    stats: DiaryStats
    items: list[DiaryEntryOut]


# ---------- movie extras ----------

class CollectionOut(BaseModel):
    id: int
    tmdb_id: int
    name: str
    overview: str
    poster_url: Optional[str]
    backdrop_url: Optional[str]
    translations: dict = {}
    movies: list[MovieOut]


class RelatedOut(BaseModel):
    collection: Optional[CollectionOut]
    similar: list[MovieOut]


class RatingHistogram(BaseModel):
    counts: list[int]  # index 0 = rating 1 ... index 9 = rating 10
    total: int
    average: Optional[float]
    mine: Optional[int] = None


class CalendarDay(BaseModel):
    date: date
    movies: list[MovieOut]


class CalendarOut(BaseModel):
    month: str
    days: list[CalendarDay]
    planned_ids: list[int]
    upcoming: list[MovieOut]


class TonightPick(BaseModel):
    movie: MovieOut
    score: float
    reasons: list[str]
    planned_by: list[UserBrief] = []
    providers: list[str] = []
    ai_reason: Optional[str] = None


class TonightOut(BaseModel):
    group: list[UserBrief]
    picks: list[TonightPick]
    ai: bool = False
    ai_intro: Optional[str] = None
    ai_note: Optional[Literal["off", "limit", "failed"]] = None
