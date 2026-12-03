from datetime import datetime
from pydantic import BaseModel, ConfigDict


class LevelOut(BaseModel):
    xp: int
    level: int
    rank: str
    level_xp: int
    next_level_xp: int


class XPEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    kind: str
    ref_id: int
    amount: int
    created_at: datetime


class RankOut(BaseModel):
    min_level: int
    name: str


class LevelsInfoOut(BaseModel):
    xp_rules: dict[str, int]
    hidden_gem_multiplier: float
    long_review_chars: int
    ranks: list[RankOut]
    perks: dict[str, int]
