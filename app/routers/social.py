from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas.series import (
    FollowsOut,
    JobResultOut,
    NotificationOut,
    SeriesDetail,
    SeriesOut,
    SeriesSearchResult,
    SuggestedPerson,
    TMDBSeriesImport,
    UnreadCountOut,
)
from app.services import follow_service, notification_service, tmdb_service
from app.services.jobs import run_daily

router = APIRouter(tags=["series, follows, notifications"])


@router.get("/series", response_model=list[SeriesOut])
def list_series(
    q: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db=Depends(get_db),
):
    return follow_service.list_series(db, q, limit, offset)


@router.get("/series/{series_id}", response_model=SeriesDetail)
def get_series(series_id: int, db=Depends(get_db)):
    return follow_service.get_series(db, series_id)


def _follow_routes(path, target):
    @router.put(f"/{path}/{{target_id}}/follow", status_code=204, name=f"follow_{target}")
    def follow(target_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
        follow_service.follow(db, current_user.id, target, target_id)

    @router.delete(f"/{path}/{{target_id}}/follow", status_code=204, name=f"unfollow_{target}")
    def unfollow(target_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
        follow_service.unfollow(db, current_user.id, target, target_id)


_follow_routes("people", "person")
_follow_routes("series", "series")
_follow_routes("studios", "studio")


@router.get("/me/follows", response_model=FollowsOut)
def my_follows(current_user=Depends(get_current_user), db=Depends(get_db)):
    return follow_service.my_follows(db, current_user.id)


@router.get("/me/suggested-people", response_model=list[SuggestedPerson])
def suggested_people(current_user=Depends(get_current_user), db=Depends(get_db)):
    return follow_service.suggested_people(db, current_user.id)


@router.get("/me/notifications", response_model=list[NotificationOut])
def my_notifications(
    unread: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    return notification_service.list_for_user(db, current_user.id, unread, limit)


@router.get("/me/notifications/unread-count", response_model=UnreadCountOut)
def unread_count(current_user=Depends(get_current_user), db=Depends(get_db)):
    return {"unread": notification_service.unread_count(db, current_user.id)}


@router.post("/me/notifications/read-all", status_code=204)
def read_all(current_user=Depends(get_current_user), db=Depends(get_db)):
    notification_service.mark_all_read(db, current_user.id)


@router.post("/me/notifications/{notification_id}/read", response_model=NotificationOut)
def read_one(notification_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return notification_service.mark_read(db, current_user.id, notification_id)


@router.get("/admin/tmdb/series/search", response_model=list[SeriesSearchResult], dependencies=[Depends(require_admin)])
def tmdb_search_series(q: str = Query(min_length=1, max_length=100), db=Depends(get_db)):
    return tmdb_service.search_series(db, tmdb_service.get_client(), q)


@router.post("/admin/tmdb/series", response_model=SeriesOut, dependencies=[Depends(require_admin)])
def tmdb_import_series(data: TMDBSeriesImport, db=Depends(get_db)):
    return tmdb_service.import_series(db, tmdb_service.get_client(), data.tmdb_id)


@router.post("/admin/jobs/daily", response_model=JobResultOut, dependencies=[Depends(require_admin)])
def daily_job(db=Depends(get_db)):
    try:
        client = tmdb_service.get_client()
    except HTTPException:
        client = None
    return run_daily(db, client)
