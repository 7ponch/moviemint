from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Series(Base):
    __tablename__ = "series"

    id: Mapped[int] = mapped_column(primary_key=True)
    tmdb_id: Mapped[Optional[int]] = mapped_column(Integer, unique=True)
    title: Mapped[str] = mapped_column(String(200))
    first_air_date: Mapped[Optional[date]] = mapped_column(Date)
    genre: Mapped[str] = mapped_column(String(50), default="", server_default="")
    description: Mapped[str] = mapped_column(String(1000), default="", server_default="")
    poster_url: Mapped[Optional[str]] = mapped_column(Text)
    backdrop_url: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(50), default="", server_default="")
    tmdb_rating: Mapped[Optional[float]] = mapped_column(Float)
    translations: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    episodes = relationship(
        "Episode", back_populates="series", cascade="all, delete-orphan", passive_deletes=True,
        order_by="(Episode.season, Episode.number)",
    )


class Episode(Base):
    __tablename__ = "episodes"
    __table_args__ = (UniqueConstraint("series_id", "season", "number", name="uq_episodes_series_season_number"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    series_id: Mapped[int] = mapped_column(ForeignKey("series.id", ondelete="CASCADE"), index=True)
    season: Mapped[int] = mapped_column(Integer)
    number: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(200), default="", server_default="")
    air_date: Mapped[Optional[date]] = mapped_column(Date, index=True)
    notified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    series = relationship("Series", back_populates="episodes")
