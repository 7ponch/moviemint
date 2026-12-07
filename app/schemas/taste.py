from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel

from app.schemas.movie import MovieOut

Lang = Literal["en", "ru", "kk"]


class TastePick(BaseModel):
    movie: MovieOut
    reason: str


class Portrait(BaseModel):
    source: Literal["ai", "basic"]
    lang: Optional[Lang] = None
    type_name: str
    tagline: str = ""
    summary: str = ""
    traits: list[str] = []
    loves: list[str] = []
    avoids: list[str] = []
    top_genres: list[str] = []
    picks: list[TastePick] = []


class TasteState(BaseModel):
    ai_enabled: bool
    signals: int
    min_signals: int
    enough_data: bool
    quiz: dict[str, str]
    refreshes_left: int
    refreshed_at: Optional[datetime]
    stale: bool
    portrait: Optional[Portrait]


class QuizAnswers(BaseModel):
    pace: Optional[Literal["slow", "fast"]] = None
    ending: Optional[Literal["open", "clear"]] = None
    feeling: Optional[Literal["laugh", "cry", "fear", "think"]] = None
    era: Optional[Literal["classic", "modern", "any"]] = None
    company: Optional[Literal["alone", "friends", "date"]] = None
