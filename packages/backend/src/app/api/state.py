import os
from typing import Literal
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Request
from pydantic import BaseModel, SecretStr, field_validator
from starlette.concurrency import run_in_threadpool

from app.api.errors import APIError
from app.db.models import Mailbox, Setting

router = APIRouter()


def bypass_ews_proxy(server: str) -> None:
    try:
        host = urlsplit(server if "://" in server else f"//{server}").hostname
    except ValueError:
        return
    if not host:
        return
    for key in ("no_proxy", "NO_PROXY"):
        values = [value.strip() for value in os.environ.get(key, "").split(",") if value.strip()]
        if host not in values:
            os.environ[key] = ",".join([*values, host])


def validate_timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError):
        raise ValueError("Invalid time zone") from None
    return value


class Settings(BaseModel):
    default_provider_id: str | None = None
    default_model: str | None = None
    approval_mode: Literal["destructive_only", "all_writes", "off"] = "destructive_only"
    user_instructions: str = ""
    timezone: str = "Asia/Tehran"

    _timezone = field_validator("timezone")(validate_timezone)


async def setting(request, key, value=None, default=None):
    async with request.app.state.db() as db:
        row = await db.get(Setting, key)
        if value is None:
            return row.value if row else default
        await db.merge(Setting(id=key, value=value))
        await db.commit()
        return value


@router.get("/settings")
async def get_settings(request: Request) -> Settings:
    return Settings.model_validate(await setting(request, "settings", default={}))


@router.put("/settings")
async def put_settings(request: Request, body: Settings) -> Settings:
    await setting(request, "settings", body.model_dump())
    return body


class MailboxFields(BaseModel):
    server: str = ""
    email: str = ""
    username: str = ""
    auth: Literal["ntlm", "basic"] = "ntlm"
    timezone: str = "Asia/Tehran"
    verify_tls: bool = True

    _timezone = field_validator("timezone")(validate_timezone)


class MailboxUpdate(MailboxFields):
    password: SecretStr | None = None


class MailboxView(MailboxFields):
    configured: bool = False
    has_password: bool = False
    status: Literal["unknown", "connected", "error"] = "unknown"
    status_detail: str | None = None


def mailbox_view(row):
    if not row:
        return MailboxView()
    return MailboxView.model_validate(
        {
            **vars(row),
            "has_password": bool(row.password_enc),
            "configured": bool(row.server and row.email and row.username and row.password_enc),
        }
    )


@router.get("/mailbox")
async def get_mailbox(request: Request) -> MailboxView:
    async with request.app.state.db() as db:
        return mailbox_view(await db.get(Mailbox, "mailbox"))


@router.put("/mailbox")
async def put_mailbox(request: Request, body: MailboxUpdate) -> MailboxView:
    async with request.app.state.mailbox_lock, request.app.state.db() as db:
        row = await db.get(Mailbox, "mailbox") or Mailbox(id="mailbox", status="unknown")
        fields = body.model_dump(exclude={"password"})
        changed = any(getattr(row, key) != value for key, value in fields.items())
        for key, value in fields.items():
            setattr(row, key, value)
        if body.password is not None:
            value = body.password.get_secret_value()
            previous = request.app.state.cipher.decrypt(row.password_enc.encode()).decode() if row.password_enc else ""
            changed |= previous != value
            row.password_enc = request.app.state.cipher.encrypt(value.encode()).decode() if value else None
        if changed:
            row.status, row.status_detail = "unknown", None
        db.add(row)
        await db.commit()
        bypass_ews_proxy(row.server)
        request.app.state.mailbox = row
        return mailbox_view(row)


class ConnectionReport(BaseModel):
    ok: bool
    code: str
    detail: str
    mailbox_name: str | None = None
    folders: int | None = None


@router.post("/mailbox/test")
async def test_mailbox(request: Request) -> ConnectionReport:
    state = request.app.state
    async with state.mailbox_lock:
        row = state.mailbox
        if row and row.status_detail == "auth_failed":
            return ConnectionReport(ok=False, code="auth_failed", detail="Update credentials before retrying.")
        report = await run_in_threadpool(state.check_mailbox)
        if row:
            async with state.db() as db:
                row.status = "connected" if report.ok else "error"
                row.status_detail = report.code
                await db.merge(row)
                await db.commit()
        return report


class ToolToggle(BaseModel):
    enabled: bool


class ToolInfo(ToolToggle):
    name: str
    title: str
    description: str
    risk: Literal["read", "write", "destructive"]


@router.get("/tools")
async def list_tools(request: Request) -> list[ToolInfo]:
    disabled = await setting(request, "disabled_tools", default={})
    tools = await request.app.state.server.list_tools()
    return [
        ToolInfo(
            name=tool.name,
            title=tool.title or tool.name.replace("_", " ").capitalize(),
            description=tool.description or "",
            risk=request.app.state.risk[tool.name],
            enabled=tool.name not in disabled,
        )
        for tool in tools
        if tool.name in request.app.state.risk
    ]


@router.put("/tools/{name}")
async def toggle_tool(request: Request, name: str, body: ToolToggle) -> ToolInfo:
    async with request.app.state.settings_lock:
        tools = await list_tools(request)
        for tool in tools:
            if tool.name == name:
                tool.enabled = body.enabled
                await setting(request, "disabled_tools", {entry.name: True for entry in tools if not entry.enabled})
                return tool
    raise APIError(404, "not_found", "Tool not found.")
