import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Request, Response
from sqlalchemy import delete, select

from app.api.errors import APIError
from app.db.models import Session

COOKIE = "outlook_session"
MAX_AGE = 30 * 24 * 3600


def now():
    return datetime.now(UTC).replace(tzinfo=None)


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def set_cookie(request: Request, response: Response, token: str):
    response.set_cookie(
        COOKIE, token, max_age=MAX_AGE, httponly=True, samesite="lax", secure=request.url.scheme == "https"
    )


async def issue(db, request: Request, response: Response):
    await revoke(db, request)
    await db.execute(delete(Session).where(Session.expires_at <= now()))
    token = secrets.token_urlsafe(32)
    db.add(Session(token_hash=digest(token), expires_at=now() + timedelta(seconds=MAX_AGE)))
    await db.commit()
    set_cookie(request, response, token)


async def revoke(db, request: Request):
    if token := request.cookies.get(COOKIE):
        await db.execute(delete(Session).where(Session.token_hash == digest(token)))


async def authenticate(request: Request, response: Response) -> bool:
    token = request.cookies.get(COOKIE)
    if not token:
        return False
    async with request.app.state.db() as db:
        row = await db.scalar(select(Session).where(Session.token_hash == digest(token), Session.expires_at > now()))
        if row is None:
            return False
        row.expires_at = now() + timedelta(seconds=MAX_AGE)
        await db.commit()
    set_cookie(request, response, token)
    return True


async def require_auth(request: Request, response: Response):
    if not await authenticate(request, response):
        raise APIError(401, "unauthenticated", "Sign in to continue.")
