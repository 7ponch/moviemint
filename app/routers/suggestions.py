from typing import Literal, Optional

from fastapi import APIRouter, Body, Depends

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas.suggestion import SuggestionApprove, SuggestionCreate, SuggestionOut
from app.services import suggestion_service

router = APIRouter(tags=["suggestions"])


@router.post("/suggestions", response_model=SuggestionOut, status_code=201)
def create_suggestion(data: SuggestionCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return suggestion_service.create(db, current_user, data)


@router.get("/me/suggestions", response_model=list[SuggestionOut])
def my_suggestions(current_user=Depends(get_current_user), db=Depends(get_db)):
    return suggestion_service.list_mine(db, current_user.id)


@router.get("/admin/suggestions", response_model=list[SuggestionOut], dependencies=[Depends(require_admin)])
def all_suggestions(status: Optional[Literal["pending", "approved", "rejected"]] = None, db=Depends(get_db)):
    return suggestion_service.list_all(db, status)


@router.post("/admin/suggestions/{suggestion_id}/approve", response_model=SuggestionOut, dependencies=[Depends(require_admin)])
def approve_suggestion(suggestion_id: int, data: SuggestionApprove = Body(default_factory=SuggestionApprove), db=Depends(get_db)):
    return suggestion_service.approve(db, suggestion_id, data)


@router.post("/admin/suggestions/{suggestion_id}/reject", response_model=SuggestionOut, dependencies=[Depends(require_admin)])
def reject_suggestion(suggestion_id: int, db=Depends(get_db)):
    return suggestion_service.reject(db, suggestion_id)
