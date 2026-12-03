XP_PER_LEVEL_STEP = 50
HIDDEN_GEM_MULTIPLIER = 1.5
LONG_REVIEW_CHARS = 200

XP_RULES = {
    "watched": 10,
    "review": 20,
    "long_review": 10,
    "first_review": 15,
    "daily": 5,
    "playlist_like": 5,
    "suggestion": 30,
}

RANKS = [
    (1, "Viewer"),
    (5, "Movie buff"),
    (10, "Critic"),
    (20, "Cinephile"),
    (35, "Legend"),
]

PERKS = {
    "playlists": 3,
    "avatar": 5,
    "suggest_movies": 10,
    "add_dubs": 15,
    "featured_reviews": 20,
}


def xp_for_level(level):
    """Total XP needed to reach `level` (level 1 starts at 0)."""
    return XP_PER_LEVEL_STEP * level * (level - 1) // 2


def level_for_xp(xp):
    level = 1
    while xp >= xp_for_level(level + 1):
        level += 1
    return level


def rank_for_level(level):
    rank = RANKS[0][1]
    for min_level, name in RANKS:
        if level >= min_level:
            rank = name
    return rank


def level_info(xp):
    level = level_for_xp(xp)
    return {
        "xp": xp,
        "level": level,
        "rank": rank_for_level(level),
        "level_xp": xp_for_level(level),
        "next_level_xp": xp_for_level(level + 1),
    }


def has_perk(user, perk):
    return user.role == "admin" or level_for_xp(user.xp) >= PERKS[perk]
