from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query

from app.database import get_db
from app.dependencies import get_current_user
from app.schemas.community import TonightOut
from app.schemas.taste import Lang, QuizAnswers, TasteState
from app.services import taste_service

router = APIRouter(tags=["taste"])


@router.get("/me/taste", response_model=TasteState)
def my_taste(current_user=Depends(get_current_user), db=Depends(get_db)):
    return taste_service.get_state(db, current_user)


@router.post("/me/taste/refresh", response_model=TasteState)
def refresh_taste(lang: Lang = "en", current_user=Depends(get_current_user), db=Depends(get_db)):
    return taste_service.refresh(db, current_user, lang)


@router.put("/me/taste/quiz", response_model=TasteState)
def save_quiz(data: QuizAnswers, current_user=Depends(get_current_user), db=Depends(get_db)):
    return taste_service.save_quiz(db, current_user, data.model_dump(exclude_none=True))


@router.get("/tonight/ai", response_model=TonightOut)
def tonight_ai(
    lang: Lang = "en",
    mood: Optional[Literal["light", "thrill", "scary", "deep", "romance", "epic", "mind"]] = None,
    max_runtime: Optional[int] = Query(default=None, ge=30, le=400),
    provider: list[str] = Query(default=[], max_length=10),
    friend: list[int] = Query(default=[], max_length=8),
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    providers = [p.strip()[:60] for p in provider if p.strip()]
    return taste_service.tonight(db, current_user, lang, mood, max_runtime, providers, friend)
