"""User reports and the admin moderation queue. Reports on the same target are handled together."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app.models import Report, Review, ReviewComment, User
from app.services import admin_service, movie_service, security_service

PAGE_SIZE = 20
REPORTS_PER_DAY = 30


def _now():
    return datetime.now(timezone.utc)


def _target(db, kind, target_id):
    model = {"review": Review, "comment": ReviewComment, "user": User}[kind]
    return db.get(model, target_id)


def _target_owner(kind, obj):
    return obj.id if kind == "user" else obj.user_id


def create_report(db, me, data):
    obj = _target(db, data.target_kind, data.target_id)
    if obj is None or (data.target_kind == "user" and obj.banned_at is not None):
        raise HTTPException(status_code=404, detail="Nothing to report here")
    if _target_owner(data.target_kind, obj) == me.id:
        raise HTTPException(status_code=400, detail="You cannot report yourself")
    today = db.scalar(select(func.count(Report.id)).where(
        Report.reporter_id == me.id, Report.created_at >= func.now() - func.make_interval(0, 0, 0, 1)))
    if today >= REPORTS_PER_DAY:
        raise HTTPException(status_code=429, detail="You have sent a lot of reports today. Try again tomorrow.")
    db.execute(
        insert(Report).values(reporter_id=me.id, target_kind=data.target_kind, target_id=data.target_id,
                              reason=data.reason, note=data.note)
        .on_conflict_do_nothing(constraint="uq_reports_once_per_target")
    )
    db.commit()


def _brief(user):
    if user is None:
        return None
    return {"id": user.id, "username": user.username, "avatar_url": user.avatar_url, "level": user.level}


def _describe(db, kind, target_id):
    obj = _target(db, kind, target_id)
    if obj is None:
        return {"exists": False}
    if kind == "user":
        return {"exists": True, "hidden": obj.banned_at is not None, "author": _brief(obj),
                "text": f"{obj.role} · joined {obj.created_at:%d %b %Y}"}
    if kind == "review":
        return {"exists": True, "hidden": obj.hidden_at is not None, "text": obj.text, "author": _brief(obj.user),
                "movie": obj.movie, "review_id": obj.id, "rating": obj.rating, "has_spoiler": obj.has_spoiler}
    review = db.get(Review, obj.review_id)
    return {"exists": True, "hidden": obj.hidden_at is not None, "text": obj.text, "author": _brief(obj.user),
            "movie": review.movie if review else None, "review_id": obj.review_id}


def list_reports(db, status="open", page=1):
    group = (Report.target_kind, Report.target_id, Report.status)
    stmt = select(
        func.min(Report.id).label("id"), *group,
        func.count(Report.id).label("reporters"),
        func.min(Report.created_at).label("created_at"),
        func.max(Report.resolved_at).label("resolved_at"),
        func.max(Report.action).label("action"),
        func.max(Report.resolved_by).label("resolved_by"),
    ).group_by(*group)
    if status != "all":
        stmt = stmt.where(Report.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    order = stmt.order_by(func.count(Report.id).desc(), func.min(Report.created_at)) if status == "open" \
        else stmt.order_by(func.max(Report.resolved_at).desc().nulls_last(), func.min(Report.id).desc())
    rows = db.execute(order.limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)).all()

    resolvers = {}
    ids = {r.resolved_by for r in rows if r.resolved_by}
    if ids:
        resolvers = dict(db.execute(select(User.id, User.username).where(User.id.in_(ids))).all())

    items = []
    for row in rows:
        details = db.execute(select(Report.reason, Report.note).where(
            Report.target_kind == row.target_kind, Report.target_id == row.target_id, Report.status == row.status)).all()
        reasons = {}
        for reason, _ in details:
            reasons[reason] = reasons.get(reason, 0) + 1
        items.append({
            "id": row.id, "target_kind": row.target_kind, "target_id": row.target_id, "status": row.status,
            "reasons": reasons, "notes": [n for _, n in details if n][:10], "reporters": row.reporters,
            "action": row.action, "created_at": row.created_at, "resolved_at": row.resolved_at,
            "resolved_by_username": resolvers.get(row.resolved_by), "target": _describe(db, row.target_kind, row.target_id),
        })
    open_count = db.scalar(select(func.count(func.distinct(func.concat(Report.target_kind, ":", Report.target_id))))
                           .where(Report.status == "open"))
    return {"items": items, "total": total, "open": open_count, "page": page, "pages": max(1, -(-total // PAGE_SIZE))}


def open_count(db):
    return db.scalar(select(func.count(func.distinct(func.concat(Report.target_kind, ":", Report.target_id))))
                     .where(Report.status == "open"))


ACTIONS_BY_KIND = {
    "review": {"dismiss", "hide", "unhide", "delete", "mark_spoiler", "ban"},
    "comment": {"dismiss", "hide", "unhide", "delete", "ban"},
    "user": {"dismiss", "ban"},
}


def resolve(db, admin, report_id, data, client):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    kind, target_id = report.target_kind, report.target_id
    if data.action not in ACTIONS_BY_KIND[kind]:
        raise HTTPException(status_code=422, detail=f"'{data.action}' is not available for a {kind}")
    obj = _target(db, kind, target_id)
    if obj is None and data.action != "dismiss":
        raise HTTPException(status_code=409, detail="The reported content no longer exists")

    owner_id = _target_owner(kind, obj) if obj is not None else None
    if data.action in ("hide", "unhide"):
        obj.hidden_at = _now() if data.action == "hide" else None
    elif data.action == "mark_spoiler":
        obj.has_spoiler = True
    elif data.action == "delete":
        movie_id = obj.movie_id if kind == "review" else None
        db.delete(obj)
        db.flush()
        if movie_id is not None:
            movie_service.recalculate_rating(db, movie_id)
    elif data.action == "ban":
        if owner_id == admin.id:
            raise HTTPException(status_code=400, detail="You cannot ban your own account")
        owner = db.get(User, owner_id)
        if owner.banned_at is None:
            admin_service.ban(db, admin, client, owner_id, data.reason or f"Reported {kind}")

    status = "dismissed" if data.action in ("dismiss", "unhide") else "resolved"
    scope = [Report.target_kind == kind, Report.target_id == target_id]
    if data.action != "unhide":
        scope.append(Report.status == "open")
    db.execute(update(Report).where(*scope).values(status=status, action=data.action, resolved_by=admin.id, resolved_at=_now()))
    owner = db.get(User, owner_id) if owner_id else None
    security_service.log(db, "admin_moderation", client, user=owner, actor=admin,
                         target_kind=kind, target_id=target_id, action=data.action, reason=data.reason or None)
    db.commit()
