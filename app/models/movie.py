from datetime import date, datetime
from typing import Optional

from sqlalchemy import CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Movie(Base):
    __tablename__ = "movies"
    __table_args__ = (
        CheckConstraint("year BETWEEN 1888 AND 2100", name="ck_movies_year"),
        CheckConstraint("section IN ('mainstream', 'hidden_gem')", name="ck_movies_section"),
        CheckConstraint("rating BETWEEN 0 AND 10", name="ck_movies_rating"),
        CheckConstraint("reviews_count >= 0", name="ck_movies_reviews_count"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(100))
    year: Mapped[int] = mapped_column(Integer)
    genre: Mapped[str] = mapped_column(String(50))
    description: Mapped[str] = mapped_column(String(1000), default="", server_default="")
    poster_url: Mapped[Optional[str]] = mapped_column(Text)
    trailer_url: Mapped[Optional[str]] = mapped_column(Text)
    section: Mapped[str] = mapped_column(String(20), default="mainstream", server_default="mainstream")
    rating: Mapped[float] = mapped_column(Float, default=0.0, server_default="0")
    reviews_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    tmdb_id: Mapped[Optional[int]] = mapped_column(Integer, unique=True)
    release_date: Mapped[Optional[date]] = mapped_column(Date, index=True)
    tmdb_rating: Mapped[Optional[float]] = mapped_column(Float)
    tmdb_vote_count: Mapped[Optional[int]] = mapped_column(Integer)
    free_stream_url: Mapped[Optional[str]] = mapped_column(Text)
    backdrop_url: Mapped[Optional[str]] = mapped_column(Text)
    scene_urls: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]")
    runtime: Mapped[Optional[int]] = mapped_column(Integer)
    collection_id: Mapped[Optional[int]] = mapped_column(ForeignKey("collections.id", ondelete="SET NULL"), index=True)
    similar_tmdb_ids: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]")
    translations: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    reviews = relationship("Review", back_populates="movie", cascade="all, delete-orphan", passive_deletes=True)
    watchlist_items = relationship("WatchlistItem", back_populates="movie", cascade="all, delete-orphan", passive_deletes=True)
    credits = relationship("Credit", back_populates="movie", cascade="all, delete-orphan", passive_deletes=True)
    watch_providers = relationship("WatchProvider", cascade="all, delete-orphan", passive_deletes=True)
    collection = relationship("Collection")


Index("uq_movies_title_lower_year", func.lower(Movie.title), Movie.year, unique=True)
