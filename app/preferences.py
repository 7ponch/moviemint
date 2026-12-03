"""Per-user settings stored as JSON in users.preferences; missing keys fall back to defaults."""
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from app.config import settings

ACCENTS = ("gold", "mint", "periwinkle", "cyan", "coral", "rose", "amber", "ivory")
# Playlist label colours (a fixed colour, never "auto").
Accent = Literal["gold", "mint", "periwinkle", "cyan", "coral", "rose", "amber", "ivory"]
# Accent preference: one of the colours above, or "auto" = use the theme's own accent.
AccentPref = Literal["auto", "gold", "mint", "periwinkle", "cyan", "coral", "rose", "amber", "ivory"]

# Colour themes. Must match THEMES in frontend/js/themes.js (checked by a test).
THEMES = (
    "mint", "indigo", "midnight", "espresso", "graphite", "noir", "neon-noir", "cyberpunk", "synthwave",
    "technicolor", "giallo", "velvet", "award-night", "sepia", "silver-screen", "darkroom",
    "spaghetti-western", "desert-epic", "wasteland", "digital-rain", "space-opera", "moonlit",
    "anti-hero", "kodachrome", "popcorn", "drive-in", "animation", "nouvelle-vague", "horror-night",
    "bollywood", "deep-sea", "arthouse",
    "frost", "linen", "screenplay", "pastel-hotel", "golden-hour", "storyboard", "fresh-mint",
    "cotton-candy", "sepia-print", "indie-morning",
)
THEME_CHOICES = (*THEMES, "auto")  # "auto" = Mint Night or Frost, following the device
LEGACY_THEME = {"dark": "indigo", "light": "frost", "system": "auto"}


def _check_theme(value):
    if value is not None and value not in THEME_CHOICES:
        raise ValueError("Unknown theme")
    return value
NOTIFY_KINDS = ("person_movie", "studio_dub", "episode", "level_up", "playlist_like",
                "new_follower", "review_like", "review_comment", "premiere")
LANGUAGES = ("en", "ru", "kk")
Language = Literal["en", "ru", "kk"]


class NotifySettings(BaseModel):
    person_movie: bool = True
    studio_dub: bool = True
    episode: bool = True
    level_up: bool = True
    playlist_like: bool = True
    new_follower: bool = True
    review_like: bool = True
    review_comment: bool = True
    premiere: bool = True


def _clean_genres(values):
    seen, out = set(), []
    for value in values:
        value = " ".join(value.split())[:50]
        if value and value.lower() not in seen:
            seen.add(value.lower())
            out.append(value)
    return out


class Preferences(BaseModel):
    model_config = ConfigDict(extra="ignore")

    background: str = "mint"
    accent: AccentPref = "auto"
    reduce_motion: bool = False
    favorite_genres: list[str] = Field(default_factory=list, max_length=10)
    recs_hide_watchlist: bool = True
    recs_include_gems: bool = True
    notify: NotifySettings = Field(default_factory=NotifySettings)
    show_activity: bool = True
    region: str = Field(default_factory=lambda: settings.tmdb_region.upper(), pattern=r"^[A-Z]{2}$")
    language: Optional[Language] = None  # None = follow the device until the user picks one

    _genres = field_validator("favorite_genres")(_clean_genres)
    _theme = field_validator("background")(_check_theme)


class NotifyUpdate(BaseModel):
    person_movie: Optional[bool] = None
    studio_dub: Optional[bool] = None
    episode: Optional[bool] = None
    level_up: Optional[bool] = None
    playlist_like: Optional[bool] = None
    new_follower: Optional[bool] = None
    review_like: Optional[bool] = None
    review_comment: Optional[bool] = None
    premiere: Optional[bool] = None


class PreferencesUpdate(BaseModel):
    background: Optional[str] = None
    accent: Optional[AccentPref] = None
    reduce_motion: Optional[bool] = None
    favorite_genres: Optional[list[str]] = Field(default=None, max_length=10)
    recs_hide_watchlist: Optional[bool] = None
    recs_include_gems: Optional[bool] = None
    notify: Optional[NotifyUpdate] = None
    show_activity: Optional[bool] = None
    region: Optional[str] = Field(default=None, pattern=r"^[A-Za-z]{2}$")
    language: Optional[Language] = None

    _theme = field_validator("background")(_check_theme)


def load(raw):
    """Stored JSON -> Preferences, dropping any keys that no longer validate."""
    raw = dict(raw) if isinstance(raw, dict) else {}
    if "background" not in raw and raw.get("theme") in LEGACY_THEME:
        raw["background"] = LEGACY_THEME[raw["theme"]]
    try:
        return Preferences.model_validate(raw)
    except ValidationError as exc:
        for error in exc.errors():
            raw.pop(error["loc"][0], None)
        return Preferences.model_validate(raw)


def merge(raw, update):
    current = load(raw).model_dump()  # also drops the legacy "theme" key
    changes = update.model_dump(exclude_unset=True, exclude_none=True)
    notify = changes.pop("notify", None)
    if notify:
        current["notify"].update(notify)
    if "region" in changes:
        changes["region"] = changes["region"].upper()
    current.update(changes)
    return Preferences.model_validate(current)
