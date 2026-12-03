from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Request

from app.database import get_db
from app.dependencies import require_admin
from app.schemas.admin import (
    AdminUserOut, AdminUserPage, BanRequest, LockoutOut, RoleChange, SecurityEventPage, SecurityOverview, UnlockRequest,
)
from app.schemas.movie import MovieOut
from app.schemas.tmdb import TMDBListImport, TMDBListImportOut, TMDBMovieImport, TMDBSearchResult
from app.services import admin_service, security_service, tmdb_service

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/tmdb/search", response_model=list[TMDBSearchResult])
def tmdb_search(q: str = Query(min_length=1, max_length=100), db=Depends(get_db)):
    return tmdb_service.search(db, tmdb_service.get_client(), q)


@router.post("/tmdb/movies", response_model=MovieOut)
def tmdb_import_movie(data: TMDBMovieImport, db=Depends(get_db)):
    return tmdb_service.import_movie(db, tmdb_service.get_client(), data.tmdb_id)


@router.post("/tmdb/lists", response_model=TMDBListImportOut)
def tmdb_import_list(data: TMDBListImport, db=Depends(get_db)):
    imported, failed = tmdb_service.import_list(db, tmdb_service.get_client(), data.name, data.pages)
    return {"imported": imported, "failed": failed}


# ---------- security ----------

@router.get("/security/overview", response_model=SecurityOverview)
def security_overview(db=Depends(get_db)):
    return admin_service.overview(db)


@router.get("/security/events", response_model=SecurityEventPage)
def security_events(
    kind: Optional[str] = Query(default=None, max_length=40),
    q: Optional[str] = Query(default=None, max_length=100),
    user_id: Optional[int] = None,
    page: int = Query(default=1, ge=1, le=10000),
    db=Depends(get_db),
):
    return admin_service.list_events(db, kind, q, user_id, page)


@router.get("/security/lockouts", response_model=list[LockoutOut])
def security_lockouts(db=Depends(get_db)):
    return security_service.current_lockouts(db)


@router.post("/security/unlock", status_code=204)
def security_unlock(data: UnlockRequest, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    security_service.unlock(db, admin, security_service.client_info(request), data.kind, data.value)


@router.get("/users", response_model=AdminUserPage)
def admin_users(
    q: Optional[str] = Query(default=None, max_length=100),
    role: Optional[Literal["user", "admin"]] = None,
    status: Optional[Literal["active", "banned"]] = None,
    page: int = Query(default=1, ge=1, le=10000),
    db=Depends(get_db),
):
    return admin_service.list_users(db, q, role, status, page)


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
def admin_change_role(user_id: int, data: RoleChange, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    return admin_service.change_role(db, admin, security_service.client_info(request), user_id, data.role)


@router.post("/users/{user_id}/ban", response_model=AdminUserOut)
def admin_ban(user_id: int, data: BanRequest, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    return admin_service.ban(db, admin, security_service.client_info(request), user_id, data.reason)


@router.post("/users/{user_id}/unban", response_model=AdminUserOut)
def admin_unban(user_id: int, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    return admin_service.unban(db, admin, security_service.client_info(request), user_id)


@router.post("/users/{user_id}/logout", response_model=AdminUserOut)
def admin_force_logout(user_id: int, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    return admin_service.force_logout(db, admin, security_service.client_info(request), user_id)


@router.delete("/users/{user_id}", status_code=204)
def admin_delete_user(user_id: int, request: Request, admin=Depends(require_admin), db=Depends(get_db)):
    admin_service.delete_user(db, admin, security_service.client_info(request), user_id)
