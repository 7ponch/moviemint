from fastapi import APIRouter, Depends, Query, Request
from app.database import get_db
from app.dependencies import get_current_user, get_optional_user
from app.levels import HIDDEN_GEM_MULTIPLIER, LONG_REVIEW_CHARS, PERKS, RANKS, XP_RULES
from app.preferences import PreferencesUpdate
from app.schemas.discover import PasswordChange, SettingsOut
from app.schemas.auth import TokenResponse
from app.schemas.level import LevelsInfoOut, XPEventOut
from app.schemas.user import UserOut, UserProfileOut, UserPublic, UserUpdate
from app.services import security_service, user_service, xp_service

router = APIRouter(tags=["users"])


@router.get("/levels", response_model=LevelsInfoOut)
def levels_info():
    return {
        "xp_rules": XP_RULES,
        "hidden_gem_multiplier": HIDDEN_GEM_MULTIPLIER,
        "long_review_chars": LONG_REVIEW_CHARS,
        "ranks": [{"min_level": lvl, "name": name} for lvl, name in RANKS],
        "perks": PERKS,
    }


@router.get("/users/leaderboard", response_model=list[UserPublic])
def leaderboard(limit: int = Query(default=20, ge=1, le=100), db=Depends(get_db)):
    return user_service.leaderboard(db, limit)


@router.get("/users/{user_id}", response_model=UserProfileOut)
def get_user(user_id: int, viewer=Depends(get_optional_user), db=Depends(get_db)):
    return user_service.get_profile(db, user_id, viewer)


@router.get("/me/xp", response_model=list[XPEventOut])
def xp_history(current_user=Depends(get_current_user), db=Depends(get_db)):
    return xp_service.history(db, current_user.id)


@router.get("/me/settings", response_model=SettingsOut)
def get_settings(current_user=Depends(get_current_user)):
    return user_service.get_settings(current_user)


@router.patch("/me/settings", response_model=SettingsOut)
def update_settings(data: PreferencesUpdate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return user_service.update_settings(db, current_user, data)


@router.post("/me/password", response_model=TokenResponse)
def change_password(data: PasswordChange, request: Request, current_user=Depends(get_current_user), db=Depends(get_db)):
    """Changes the password, signs out every other session and returns a fresh token for this one."""
    token = user_service.change_password(db, current_user, data)
    security_service.log(db, "password_change", security_service.client_info(request), user=current_user)
    db.commit()
    return token


@router.patch("/me", response_model=UserOut)
def update_me(data: UserUpdate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return user_service.update_user(db, current_user.id, data)


@router.delete("/me", status_code=204)
def delete_me(current_user=Depends(get_current_user), db=Depends(get_db)):
    user_service.delete_user(db, current_user.id)
