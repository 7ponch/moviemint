from typing import Optional

from pydantic import BaseModel

from app.schemas.movie import MovieOut
from app.schemas.playlist import PlaylistSummary
from app.schemas.reviews import ReviewOut


class PopularMovie(BaseModel):
    movie: MovieOut
    viewers: int


class ReviewWithMovie(ReviewOut):
    movie: MovieOut


class HomeReviews(BaseModel):
    featured: list[ReviewWithMovie]
    praised: list[ReviewWithMovie]
    criticized: list[ReviewWithMovie]


class HomeOut(BaseModel):
    pick: Optional[MovieOut]
    best_new: list[MovieOut]
    hidden_gems: list[MovieOut]
    new_releases: list[MovieOut]
    popular: list[PopularMovie]
    reviews: HomeReviews
    playlists: list[PlaylistSummary]
