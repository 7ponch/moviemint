from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import Date, cast, func, or_, select

from app.models import Review, SecurityEvent, User
from app.models.user import ROLE_ADMIN
from app.services import security_service, user_service

PAGE_SIZE = 25
ACTIVITY_DAYS = 7
BLOCKED_KINDS = ("login_locked", "login_banned", "register_limited")


def _now():
    return datetime.now(timezone.utc)


def _count(db, stmt):
    return db.scalar(stmt) or 0


def _events_since(db, kinds, since):
    return _count(db, select(func.count(SecurityEvent.id)).where(SecurityEvent.kind.in_(kinds), SecurityEvent.created_at >= since))


def _daily_activity(db):
    first_day = date.today() - timedelta(days=ACTIVITY_DAYS - 1)
    day = cast(func.timezone("UTC", SecurityEvent.created_at), Date)
    rows = db.execute(
        select(day, SecurityEvent.kind, func.count(SecurityEvent.id))
        .where(SecurityEvent.kind.in_(("login_success", "login_failed")), day >= first_day)
        .group_by(day, SecurityEvent.kind)
    ).all()
    per_day = {}
    for d, kind, n in rows:
        per_day.setdefault(d, {})[kind] = n
    days = (first_day + timedelta(days=i) for i in range(ACTIVITY_DAYS))
    return [
        {"day": d, "logins": per_day.get(d, {}).get("login_success", 0), "failed": per_day.get(d, {}).get("login_failed", 0)}
        for d in days
    ]


def overview(db):
    now = _now()
    day_ago = now - timedelta(hours=24)
    return {
        "users": _count(db, select(func.count(User.id))),
        "admins": _count(db, select(func.count(User.id)).where(User.role == ROLE_ADMIN)),
        "banned": _count(db, select(func.count(User.id)).where(User.banned_at.is_not(None))),
        "new_users_7d": _count(db, select(func.count(User.id)).where(User.created_at >= now - timedelta(days=7))),
        "logins_24h": _events_since(db, ("login_success",), day_ago),
        "failed_24h": _events_since(db, ("login_failed",), day_ago),
        "locked_now": len(security_service.current_lockouts(db)),
        "blocked_24h": _events_since(db, BLOCKED_KINDS, day_ago),
        "daily": _daily_activity(db),
    }


# ---------- users ----------

def _user_extras(db, ids):
    """Last sign-in (time + IP), failed attempts in 24h and review count for a page of users."""
    if not ids:
        return {}, {}, {}
    ranked = (
        select(
            SecurityEvent.user_id,
            SecurityEvent.created_at,
            SecurityEvent.ip,
            func.row_number().over(partition_by=SecurityEvent.user_id, order_by=SecurityEvent.created_at.desc()).label("rn"),
        )
        .where(SecurityEvent.kind == "login_success", SecurityEvent.user_id.in_(ids))
        .subquery()
    )
    last_login = {uid: (at, ip) for uid, at, ip, _ in db.execute(select(ranked).where(ranked.c.rn == 1)).all()}
    failed = dict(db.execute(
        select(SecurityEvent.user_id, func.count(SecurityEvent.id))
        .where(
            SecurityEvent.kind == "login_failed",
            SecurityEvent.user_id.in_(ids),
            SecurityEvent.created_at >= _now() - timedelta(hours=24),
        )
        .group_by(SecurityEvent.user_id)
    ).all())
    reviews = dict(db.execute(
        select(Review.user_id, func.count(Review.id)).where(Review.user_id.in_(ids)).group_by(Review.user_id)
    ).all())
    return last_login, failed, reviews


def _user_row(user, last_login=None, failed=0, reviews=0):
    at, ip = last_login or (None, None)
    return {
        "id": user.id, "username": user.username, "email": user.email, "role": user.role,
        "avatar_url": user.avatar_url, "created_at": user.created_at, "level": user.level,
        "banned_at": user.banned_at, "ban_reason": user.ban_reason,
        "last_login_at": at, "last_login_ip": ip, "failed_24h": failed, "reviews_count": reviews,
    }


def list_users(db, q=None, role=None, status=None, page=1):
    stmt = select(User)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.username).like(like), func.lower(User.email).like(like)))
    if role:
        stmt = stmt.where(User.role == role)
    if status == "banned":
        stmt = stmt.where(User.banned_at.is_not(None))
    elif status == "active":
        stmt = stmt.where(User.banned_at.is_(None))
    total = _count(db, select(func.count()).select_from(stmt.subquery()))
    users = db.scalars(
        stmt.order_by(User.created_at.desc(), User.id.desc()).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
    ).all()
    last_login, failed, reviews = _user_extras(db, [u.id for u in users])
    items = [_user_row(u, last_login.get(u.id), failed.get(u.id, 0), reviews.get(u.id, 0)) for u in users]
    return {"items": items, "total": total, "page": page, "page_size": PAGE_SIZE}


def _fresh_row(db, user):
    last_login, failed, reviews = _user_extras(db, [user.id])
    return _user_row(user, last_login.get(user.id), failed.get(user.id, 0), reviews.get(user.id, 0))


def _target(db, actor, user_id, action):
    user = user_service.get_user(db, user_id)
    if user.id == actor.id:
        raise HTTPException(status_code=400, detail=f"You can't {action} your own account")
    return user


def _guard_last_admin(db, user):
    if user.role != ROLE_ADMIN or user.banned_at is not None:
        return
    others = _count(db, select(func.count(User.id)).where(
        User.role == ROLE_ADMIN, User.banned_at.is_(None), User.id != user.id
    ))
    if others == 0:
        raise HTTPException(status_code=400, detail="This is the last active admin")


def _sign_out(user):
    user.token_version = (user.token_version or 0) + 1


def change_role(db, actor, client, user_id, role):
    user = _target(db, actor, user_id, "change the role of")
    if user.role != role:
        if role != ROLE_ADMIN:
            _guard_last_admin(db, user)
        old = user.role
        user.role = role
        _sign_out(user)  # tokens carry the role, so old ones must not keep it
        security_service.log(db, "admin_role_change", client, user=user, actor=actor, old=old, new=role)
        db.commit()
    return _fresh_row(db, user)


def ban(db, actor, client, user_id, reason):
    user = _target(db, actor, user_id, "ban")
    _guard_last_admin(db, user)
    user.banned_at = _now()
    user.ban_reason = reason.strip() or None
    _sign_out(user)
    security_service.log(db, "admin_ban", client, user=user, actor=actor, reason=user.ban_reason)
    db.commit()
    return _fresh_row(db, user)


def unban(db, actor, client, user_id):
    user = user_service.get_user(db, user_id)
    if user.banned_at is not None:
        user.banned_at = None
        user.ban_reason = None
        security_service.log(db, "admin_unban", client, user=user, actor=actor)
        db.commit()
    return _fresh_row(db, user)


def force_logout(db, actor, client, user_id):
    user = user_service.get_user(db, user_id)
    _sign_out(user)
    security_service.log(db, "admin_force_logout", client, user=user, actor=actor)
    db.commit()
    return _fresh_row(db, user)


def delete_user(db, actor, client, user_id):
    user = _target(db, actor, user_id, "delete")
    _guard_last_admin(db, user)
    security_service.log(
        db, "admin_delete_user", client, actor=actor, username=user.username, deleted_user_id=user.id, email=user.email
    )
    user_service.delete_user(db, user_id)  # commits the log entry together with the delete


# ---------- audit log ----------

def list_events(db, kind=None, q=None, user_id=None, page=1):
    stmt = select(SecurityEvent)
    if kind == "admin":
        stmt = stmt.where(SecurityEvent.kind.like("admin_%"))
    elif kind == "blocked":
        stmt = stmt.where(SecurityEvent.kind.in_(BLOCKED_KINDS))
    elif kind:
        stmt = stmt.where(SecurityEvent.kind == kind)
    if q:
        stmt = stmt.where(security_service.search_condition(q))
    if user_id:
        stmt = stmt.where(or_(SecurityEvent.user_id == user_id, SecurityEvent.actor_id == user_id))
    total = _count(db, select(func.count()).select_from(stmt.subquery()))
    events = db.scalars(
        stmt.order_by(SecurityEvent.created_at.desc(), SecurityEvent.id.desc())
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
    ).all()
    actor_ids = {e.actor_id for e in events if e.actor_id}
    actors = dict(db.execute(select(User.id, User.username).where(User.id.in_(actor_ids))).all()) if actor_ids else {}
    fields = ("id", "kind", "user_id", "actor_id", "username", "ip", "user_agent", "detail", "created_at")
    items = [{**{f: getattr(e, f) for f in fields}, "actor_username": actors.get(e.actor_id)} for e in events]
    return {"items": items, "total": total, "page": page, "page_size": PAGE_SIZE}
