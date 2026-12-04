from time import monotonic

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from app.api.errors import APIError
from app.db.models import Admin
from app.security.sessions import COOKIE, authenticate, issue, revoke

router = APIRouter(prefix="/auth", tags=["auth"])
hasher = PasswordHasher()


class Password(BaseModel):
    password: str = Field(min_length=1, max_length=1024)


class AuthState(BaseModel):
    setup_required: bool
    authenticated: bool


@router.get("/me")
async def me(request: Request, response: Response) -> AuthState:
    async with request.app.state.db() as db:
        return AuthState(
            setup_required=await db.get(Admin, "admin") is None, authenticated=await authenticate(request, response)
        )


@router.post("/setup", status_code=204)
async def setup(body: Password, request: Request, response: Response):
    async with request.app.state.db() as db:
        if await db.get(Admin, "admin"):
            raise APIError(409, "already_configured", "An admin password is already configured.")
        db.add(Admin(id="admin", password_hash=await run_in_threadpool(hasher.hash, body.password)))
        try:
            await issue(db, request, response)
        except IntegrityError:
            raise APIError(409, "already_configured", "An admin password is already configured.") from None


@router.post("/login", status_code=204)
async def login(body: Password, request: Request, response: Response):
    ip = request.client.host if request.client else "unknown"
    current = monotonic()
    attempts = request.app.state.login_attempts
    for key in list(attempts):
        attempts[key] = [entry for entry in attempts[key] if entry > current - 60]
        if not attempts[key]:
            del attempts[key]
    entries = attempts.setdefault(ip, [])
    if len(entries) >= 5:
        raise APIError(429, "rate_limited", "Try again in a minute.")
    entries.append(current)
    async with request.app.state.db() as db:
        admin = await db.get(Admin, "admin")
        if not admin:
            raise APIError(401, "invalid_password", "Invalid password.")
        try:
            await run_in_threadpool(hasher.verify, admin.password_hash, body.password)
        except VerifyMismatchError:
            raise APIError(401, "invalid_password", "Invalid password.") from None
        await issue(db, request, response)


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response):
    async with request.app.state.db() as db:
        await revoke(db, request)
        await db.commit()
    response.delete_cookie(COOKIE, httponly=True, samesite="lax", secure=request.url.scheme == "https")
