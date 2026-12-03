from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import and_, func, or_, select

from app.models import SecurityEvent

LOCK_WINDOW = timedelta(minutes=15)
MAX_FAILS_PER_USERNAME = 5
MAX_FAILS_PER_IP = 20
REGISTER_WINDOW = timedelta(hours=1)
MAX_REGISTERS_PER_IP = 5
USER_AGENT_MAX = 300



def client_info(request):
    ip = request.client.host if request.client else None
    agent = (request.headers.get("user-agent") or "")[:USER_AGENT_MAX] or None
    return {"ip": ip, "user_agent": agent}


def log(db, kind, client=None, *, user=None, actor=None, username=None, **detail):
    """Adds an audit event to the session; the caller commits."""
    client = client or {}
    db.add(SecurityEvent(
        kind=kind,
        user_id=user.id if user is not None else None,
        actor_id=actor.id if actor is not None else None,
        username=(username or (user.username if user is not None else None) or None),
        ip=client.get("ip"),
        user_agent=client.get("user_agent"),
        detail=detail,
    ))


def _now():
    return datetime.now(timezone.utc)


def _unlocked(target_kind):
    return and_(SecurityEvent.kind == "admin_unlock", SecurityEvent.detail["target_kind"].astext == target_kind)


def _resets(target_kind, condition):
    """Events after which earlier failures no longer count: a good sign-in, or an admin unlock."""
    if target_kind == "username":
        return and_(condition, or_(SecurityEvent.kind == "login_success", _unlocked("username")))
    return and_(condition, _unlocked("ip"))


def _recent_fails(db, condition, target_kind):
    since = _now() - LOCK_WINDOW
    reset = db.scalar(select(func.max(SecurityEvent.created_at)).where(_resets(target_kind, condition)))
    if reset is not None and reset > since:
        since = reset
    return db.scalars(
        select(SecurityEvent.created_at)
        .where(SecurityEvent.kind == "login_failed", SecurityEvent.created_at > since, condition)
        .order_by(SecurityEvent.created_at.desc())
    ).all()


def _retry_after(fails, limit):
    if len(fails) < limit:
        return 0
    unlock_at = fails[limit - 1] + LOCK_WINDOW
    return max(1, int((unlock_at - _now()).total_seconds()))


def _username_cond(username):
    return func.lower(SecurityEvent.username) == username.lower()


def _ip_cond(ip):
    return SecurityEvent.ip == ip


def lock_status(db, username, ip):
    """Seconds until this username / IP may try again (0 when not locked)."""
    wait = 0
    if username:
        wait = _retry_after(_recent_fails(db, _username_cond(username), "username"), MAX_FAILS_PER_USERNAME)
    if ip:
        wait = max(wait, _retry_after(_recent_fails(db, _ip_cond(ip), "ip"), MAX_FAILS_PER_IP))
    return wait


def too_many_requests(seconds, detail):
    minutes = max(1, round(seconds / 60))
    return HTTPException(
        status_code=429,
        detail=f"{detail} Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
        headers={"Retry-After": str(seconds)},
    )


def check_register_limit(db, client):
    ip = client.get("ip")
    if not ip:
        return
    since = _now() - REGISTER_WINDOW
    recent = db.scalars(
        select(SecurityEvent.created_at)
        .where(SecurityEvent.kind == "register", _ip_cond(ip), SecurityEvent.created_at > since)
        .order_by(SecurityEvent.created_at.desc())
    ).all()
    if len(recent) >= MAX_REGISTERS_PER_IP:
        wait = int((recent[MAX_REGISTERS_PER_IP - 1] + REGISTER_WINDOW - _now()).total_seconds())
        log(db, "register_limited", client)
        db.commit()
        raise too_many_requests(max(1, wait), "Too many new accounts from this network.")


def current_lockouts(db):
    """Usernames and IPs that are locked right now."""
    since = _now() - LOCK_WINDOW
    rows = db.execute(
        select(func.lower(SecurityEvent.username), SecurityEvent.ip)
        .where(SecurityEvent.kind == "login_failed", SecurityEvent.created_at > since)
        .distinct()
    ).all()
    out, seen = [], set()
    for username, ip in rows:
        if username and ("username", username) not in seen:
            seen.add(("username", username))
            fails = _recent_fails(db, _username_cond(username), "username")
            wait = _retry_after(fails, MAX_FAILS_PER_USERNAME)
            if wait:
                out.append({"kind": "username", "value": username, "failures": len(fails), "retry_after": wait})
        if ip and ("ip", ip) not in seen:
            seen.add(("ip", ip))
            fails = _recent_fails(db, _ip_cond(ip), "ip")
            wait = _retry_after(fails, MAX_FAILS_PER_IP)
            if wait:
                out.append({"kind": "ip", "value": ip, "failures": len(fails), "retry_after": wait})
    return sorted(out, key=lambda x: -x["retry_after"])


def unlock(db, actor, client, kind, value):
    if kind == "username":
        log(db, "admin_unlock", client, actor=actor, username=value, target_kind=kind, target=value)
    else:
        # IP unlocks are matched on the event's ip column
        db.add(SecurityEvent(kind="admin_unlock", actor_id=actor.id, ip=value,
                             user_agent=client.get("user_agent"), detail={"target_kind": kind, "target": value}))
    db.commit()


def search_condition(q):
    like = f"%{q.lower()}%"
    return or_(func.lower(SecurityEvent.username).like(like), SecurityEvent.ip.like(like))
