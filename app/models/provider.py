from typing import Optional

from sqlalchemy import CheckConstraint, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

PROVIDER_KINDS = ("flatrate", "free", "ads", "rent", "buy")


class WatchProvider(Base):
    __tablename__ = "watch_providers"
    __table_args__ = (
        UniqueConstraint("movie_id", "region", "provider_name", "kind", name="uq_watch_providers"),
        CheckConstraint("kind IN ('flatrate', 'free', 'ads', 'rent', 'buy')", name="ck_watch_providers_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    movie_id: Mapped[int] = mapped_column(ForeignKey("movies.id", ondelete="CASCADE"), index=True)
    region: Mapped[str] = mapped_column(String(2))
    provider_name: Mapped[str] = mapped_column(String(100))
    kind: Mapped[str] = mapped_column(String(10))
    logo_url: Mapped[Optional[str]] = mapped_column(Text)
    link: Mapped[Optional[str]] = mapped_column(Text)
