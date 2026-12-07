from datetime import date, datetime
from typing import Optional

from sqlalchemy import CheckConstraint, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

CREDIT_ROLES = ("actor", "director", "writer", "composer", "cinematographer")


class Person(Base):
    __tablename__ = "people"

    id: Mapped[int] = mapped_column(primary_key=True)
    tmdb_id: Mapped[Optional[int]] = mapped_column(Integer, unique=True)
    name: Mapped[str] = mapped_column(String(200))
    profile_url: Mapped[Optional[str]] = mapped_column(Text)
    known_for: Mapped[str] = mapped_column(String(50), default="", server_default="")
    # filled lazily from TMDB the first time someone opens the person's page
    biography: Mapped[str] = mapped_column(Text, default="", server_default="")
    birthday: Mapped[Optional[date]] = mapped_column(Date)
    deathday: Mapped[Optional[date]] = mapped_column(Date)
    place_of_birth: Mapped[str] = mapped_column(String(200), default="", server_default="")
    popularity: Mapped[Optional[float]] = mapped_column(Float)
    translations: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    details_fetched_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    credits = relationship("Credit", back_populates="person", cascade="all, delete-orphan", passive_deletes=True)


class Credit(Base):
    __tablename__ = "credits"
    __table_args__ = (
        UniqueConstraint("movie_id", "person_id", "role", name="uq_credits_movie_person_role"),
        CheckConstraint(f"role IN ({', '.join(repr(r) for r in CREDIT_ROLES)})", name="ck_credits_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    movie_id: Mapped[int] = mapped_column(ForeignKey("movies.id", ondelete="CASCADE"), index=True)
    person_id: Mapped[int] = mapped_column(ForeignKey("people.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    character: Mapped[str] = mapped_column(String(200), default="", server_default="")  # crew: the TMDB job
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    movie = relationship("Movie", back_populates="credits")
    person = relationship("Person", back_populates="credits")
