from fastapi import APIRouter, Depends

from app.database import get_db
from app.schemas.person import MovieCreditOut, PersonDetailOut
from app.services import person_service

router = APIRouter(tags=["people"])


@router.get("/people/{person_id}", response_model=PersonDetailOut)
def get_person(person_id: int, db=Depends(get_db)):
    return person_service.get_person(db, person_id)


@router.get("/movies/{movie_id}/credits", response_model=list[MovieCreditOut])
def movie_credits(movie_id: int, db=Depends(get_db)):
    return person_service.movie_credits(db, movie_id)
