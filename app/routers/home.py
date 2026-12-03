from fastapi import APIRouter, Depends

from app.database import get_db
from app.schemas.home import HomeOut
from app.services import home_service

router = APIRouter(tags=["home"])


@router.get("/home", response_model=HomeOut)
def home(db=Depends(get_db)):
    return home_service.get_home(db)
