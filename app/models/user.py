from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.levels import level_info

ROLE_USER = "user"
ROLE_ADMIN = "admin"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(30))
    email: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(10), default=ROLE_USER, server_default=ROLE_USER)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text)
    xp: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    preferences: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    banned_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    ban_reason: Mapped[Optional[str]] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    reviews = relationship("Review", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    watchlist_items = relationship("WatchlistItem", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)

    @property
    def level(self):
        return level_info(self.xp or 0)


Index("uq_users_username_lower", func.lower(User.username), unique=True)
Index("uq_users_email_lower", func.lower(User.email), unique=True)
