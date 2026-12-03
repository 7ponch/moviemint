from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.movie import MovieOut

URL_PATTERN = r"^https?://\S+$"
LANGUAGE_PATTERN = r"^[a-z]{2}(-[A-Z]{2})?$"


def _clean_name(value):
    if value is None:
        return value
    value = " ".join(value.split())
    if not value:
        raise ValueError("Name cannot be blank")
    return value


class StudioCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    url: Optional[str] = Field(default=None, max_length=500, pattern=URL_PATTERN)
    description: str = Field(default="", max_length=1000)

    _name = field_validator("name")(_clean_name)


class StudioUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https?://\S+)?$")
    description: Optional[str] = Field(default=None, max_length=1000)

    _name = field_validator("name")(_clean_name)


class StudioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    url: Optional[str]
    description: str


class DubCreate(BaseModel):
    studio_id: int = Field(gt=0)
    language: str = Field(pattern=LANGUAGE_PATTERN)
    watch_url: Optional[str] = Field(default=None, max_length=500, pattern=URL_PATTERN)


class DubOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    movie_id: int
    language: str
    watch_url: Optional[str]
    added_by: Optional[int]
    created_at: datetime
    studio: StudioOut


class StudioDubOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    language: str
    watch_url: Optional[str]
    movie: MovieOut


class StudioDetail(StudioOut):
    dubs: list[StudioDubOut]


class ProviderOut(BaseModel):
    name: str
    logo_url: Optional[str]


class ProvidersByKind(BaseModel):
    flatrate: list[ProviderOut] = []
    free: list[ProviderOut] = []
    ads: list[ProviderOut] = []
    rent: list[ProviderOut] = []
    buy: list[ProviderOut] = []


class WatchOut(BaseModel):
    region: str
    link: Optional[str]
    providers: ProvidersByKind
    free_stream_url: Optional[str]
    dubs: list[DubOut]
