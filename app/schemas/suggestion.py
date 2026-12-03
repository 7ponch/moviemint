from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class SuggestionCreate(BaseModel):
    tmdb_id: Optional[int] = Field(default=None, gt=0)
    title: str = Field(min_length=1, max_length=100)
    year: Optional[int] = Field(default=None, ge=1888, le=2100)
    note: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def need_tmdb_or_year(self):
        if self.tmdb_id is None and self.year is None:
            raise ValueError("Give either a TMDB id or a year")
        return self


class SuggestionApprove(BaseModel):
    genre: str = Field(default="Unknown", min_length=1, max_length=50)


class SuggestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    tmdb_id: Optional[int]
    title: str
    year: Optional[int]
    note: str
    status: Literal["pending", "approved", "rejected"]
    movie_id: Optional[int]
    created_at: datetime
