from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas.watch import DubCreate, DubOut, StudioCreate, StudioDetail, StudioOut, StudioUpdate, WatchOut
from app.services import watch_service

router = APIRouter(tags=["where to watch"])


@router.get("/movies/{movie_id}/watch", response_model=WatchOut)
def where_to_watch(
    movie_id: int,
    region: Optional[str] = Query(default=None, pattern=r"^[A-Za-z]{2}$"),
    db=Depends(get_db),
):
    return watch_service.where_to_watch(db, movie_id, region)


@router.post("/movies/{movie_id}/dubs", response_model=DubOut, status_code=201)
def add_dub(movie_id: int, data: DubCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return watch_service.add_dub(db, movie_id, current_user, data)


@router.delete("/dubs/{dub_id}", status_code=204)
def delete_dub(dub_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    watch_service.delete_dub(db, dub_id, current_user)


@router.get("/studios", response_model=list[StudioOut])
def list_studios(q: Optional[str] = Query(default=None, max_length=100), db=Depends(get_db)):
    return watch_service.list_studios(db, q)


@router.post("/studios", response_model=StudioOut, status_code=201)
def create_studio(data: StudioCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return watch_service.create_studio(db, current_user, data)


@router.get("/studios/{studio_id}", response_model=StudioDetail)
def get_studio(studio_id: int, db=Depends(get_db)):
    return watch_service.get_studio(db, studio_id)


@router.patch("/studios/{studio_id}", response_model=StudioOut, dependencies=[Depends(require_admin)])
def update_studio(studio_id: int, data: StudioUpdate, db=Depends(get_db)):
    return watch_service.update_studio(db, studio_id, data)


@router.delete("/studios/{studio_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_studio(studio_id: int, db=Depends(get_db)):
    watch_service.delete_studio(db, studio_id)
