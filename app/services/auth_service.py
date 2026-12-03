from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import User
from app.security import create_access_token, hash_password, verify_dummy_password, verify_password
from app.services import security_service
from app.services.common import commit_or_409


def register(db, data, client):
    security_service.check_register_limit(db, client)
    if db.scalar(select(User.id).where(func.lower(User.username) == data.username.lower())) is not None:
        raise HTTPException(status_code=409, detail="Username already taken")
    if db.scalar(select(User.id).where(func.lower(User.email) == str(data.email).lower())) is not None:
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(username=data.username, email=str(data.email), password_hash=hash_password(data.password))
    db.add(user)
    commit_or_409(db, "Username or email already in use")
    security_service.log(db, "register", client, user=user)
    db.commit()
    return user


def _invalid_credentials():
    return HTTPException(
        status_code=401,
        detail="Invalid username or password",
        headers={"WWW-Authenticate": "Bearer"},
    )


def login(db, data, client):
    wait = security_service.lock_status(db, data.username, client.get("ip"))
    if wait:
        security_service.log(db, "login_locked", client, username=data.username[:100])
        db.commit()
        raise security_service.too_many_requests(wait, "Too many failed sign-in attempts.")

    user = db.scalar(select(User).where(func.lower(User.username) == data.username.lower()))
    if user is None:
        verify_dummy_password(data.password)
    elif verify_password(data.password, user.password_hash):
        if user.banned_at is not None:
            security_service.log(db, "login_banned", client, user=user)
            db.commit()
            reason = f": {user.ban_reason}" if user.ban_reason else ""
            raise HTTPException(status_code=403, detail=f"This account is suspended{reason}")
        security_service.log(db, "login_success", client, user=user)
        db.commit()
        return {"access_token": create_access_token(user), "token_type": "bearer"}

    security_service.log(db, "login_failed", client, user=user, username=data.username[:100])
    db.commit()
    raise _invalid_credentials()
