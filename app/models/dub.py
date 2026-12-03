from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class DubbingStudio(Base):
    __tablename__ = "dubbing_studios"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    url: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[str] = mapped_column(String(1000), default="", server_default="")
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    dubs = relationship("MovieDub", back_populates="studio", cascade="all, delete-orphan", passive_deletes=True)


Index("uq_dubbing_studios_name_lower", func.lower(DubbingStudio.name), unique=True)


class MovieDub(Base):
    __tablename__ = "movie_dubs"
    __table_args__ = (UniqueConstraint("movie_id", "studio_id", "language", name="uq_movie_dubs"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    movie_id: Mapped[int] = mapped_column(ForeignKey("movies.id", ondelete="CASCADE"), index=True)
    studio_id: Mapped[int] = mapped_column(ForeignKey("dubbing_studios.id", ondelete="CASCADE"), index=True)
    language: Mapped[str] = mapped_column(String(10))
    watch_url: Mapped[Optional[str]] = mapped_column(Text)
    added_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    studio = relationship("DubbingStudio", back_populates="dubs")
    movie = relationship("Movie")
