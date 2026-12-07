from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class TasteProfile(Base):
    """A user's film-taste portrait ("кинотип"), cached until enough new activity piles up."""

    __tablename__ = "taste_profiles"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    portrait: Mapped[Optional[dict]] = mapped_column(JSONB)
    quiz: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    signals_seen: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    usage: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    refreshed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
