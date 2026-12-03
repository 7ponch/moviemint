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
    credits: list[PersonCreditOut]
