from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.movie import MovieOut


class PersonOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tmdb_id: Optional[int]
    name: str
    profile_url: Optional[str]
    known_for: str


class MovieCreditOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    role: str
    character: str
    person: PersonOut


class PersonCreditOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    role: str
    character: str
    movie: MovieOut


class PersonDetailOut(PersonOut):
    biography: str = ""
    birthday: Optional[date] = None
    deathday: Optional[date] = None
    place_of_birth: str = ""
    translations: dict = {}
    followers_count: int = 0
    credits: list[PersonCreditOut]


class PersonCard(BaseModel):
    person: PersonOut
    films_count: int
    roles: list[str]


class FollowedPersonRole(BaseModel):
    person: PersonOut
    role: str


class FollowedFilm(BaseModel):
    movie: MovieOut
    people: list[FollowedPersonRole]
