from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query

from app.database import get_db
from app.dependencies import get_current_user
from app.schemas.person import FollowedFilm, MovieCreditOut, PersonCard, PersonDetailOut
from app.services import person_service

router = APIRouter(tags=["people"])


@router.get("/people", response_model=list[PersonCard])
def list_people(
    role: Optional[Literal["actor", "director", "writer", "composer", "cinematographer"]] = None,
    q: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=person_service.PEOPLE_PAGE, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db=Depends(get_db),
):
    return person_service.list_people(db, role, q, limit, offset)


@router.get("/me/followed-people/films", response_model=list[FollowedFilm])
def followed_films(current_user=Depends(get_current_user), db=Depends(get_db)):
    return person_service.followed_films(db, current_user.id)


@router.get("/people/{person_id}", response_model=PersonDetailOut)
def get_person(person_id: int, db=Depends(get_db)):
    return person_service.get_person(db, person_id)


@router.get("/movies/{movie_id}/credits", response_model=list[MovieCreditOut])
def movie_credits(movie_id: int, db=Depends(get_db)):
    return person_service.movie_credits(db, movie_id)
