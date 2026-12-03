from typing import Optional

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

CREDIT_ROLES = ("actor", "director")


class Person(Base):
    __tablename__ = "people"

    id: Mapped[int] = mapped_column(primary_key=True)
    tmdb_id: Mapped[Optional[int]] = mapped_column(Integer, unique=True)
    name: Mapped[str] = mapped_column(String(200))
    profile_url: Mapped[Optional[str]] = mapped_column(Text)
    known_for: Mapped[str] = mapped_column(String(50), default="", server_default="")

    credits = relationship("Credit", back_populates="person", cascade="all, delete-orphan", passive_deletes=True)


class Credit(Base):
    __tablename__ = "credits"
    __table_args__ = (
        UniqueConstraint("movie_id", "person_id", "role", name="uq_credits_movie_person_role"),
        CheckConstraint("role IN ('actor', 'director')", name="ck_credits_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    movie_id: Mapped[int] = mapped_column(ForeignKey("movies.id", ondelete="CASCADE"), index=True)
    person_id: Mapped[int] = mapped_column(ForeignKey("people.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    character: Mapped[str] = mapped_column(String(200), default="", server_default="")
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    movie = relationship("Movie", back_populates="credits")
    person = relationship("Person", back_populates="credits")
