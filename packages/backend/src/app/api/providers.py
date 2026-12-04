from datetime import datetime
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, Request
from pydantic import AnyHttpUrl, BaseModel, ConfigDict, SecretStr
from pydantic_ai import Agent
from pydantic_ai.exceptions import ModelHTTPError
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from sqlalchemy import select

from app.api.errors import APIError
from app.db.models import Provider

router = APIRouter(prefix="/providers", tags=["providers"])
Kind = Literal["openai_compatible", "openrouter", "codex_subscription"]
OPENROUTER = "https://openrouter.ai/api/v1"


class ProviderUpdate(BaseModel):
    name: str | None = None
    base_url: AnyHttpUrl | None = None
    api_key: SecretStr | None = None
    default_model: str | None = None


class ProviderCreate(ProviderUpdate):
    name: str
    kind: Kind


class ProviderView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    kind: Kind
    base_url: str | None
    default_model: str | None
    status: Literal["ready", "error", "needs_auth"]
    status_detail: str | None
    account_label: str | None
    has_secret: bool
    created_at: datetime


def view(row):
    return ProviderView.model_validate(
        {
            field: bool(row.secret_enc) if field == "has_secret" else getattr(row, field)
            for field in ProviderView.model_fields
        }
    )


async def find(db, id):
    row = await db.get(Provider, id)
    if not row:
        raise APIError(404, "not_found", "Provider not found.")
    return row


def codex_disabled():
    raise APIError(503, "codex_disabled", "Codex subscription access is disabled pending verification.")


def update(row, body, cipher):
    for key in ("name", "default_model"):
        if key in body.model_fields_set and (key != "name" or body.name is not None):
            setattr(row, key, getattr(body, key))
    if row.kind == "openrouter":
        row.base_url = OPENROUTER
    elif "base_url" in body.model_fields_set:
        url = body.base_url
        if url and (url.username or url.password or url.query or url.fragment):
            raise APIError(422, "invalid_base_url", "Use a base URL without credentials, query, or fragment.")
        row.base_url = str(url).rstrip("/") if url else None
    if "api_key" in body.model_fields_set:
        key = body.api_key.get_secret_value() if body.api_key else ""
        row.secret_enc = cipher.encrypt(key.encode()).decode() if key else None
    row.status = "needs_auth" if row.kind == "openrouter" and not row.secret_enc else "ready"
    row.status_detail = None


@router.get("")
async def providers(request: Request) -> list[ProviderView]:
    async with request.app.state.db() as db:
        return [view(row) for row in await db.scalars(select(Provider).order_by(Provider.created_at))]


@router.post("")
async def create_provider(request: Request, body: ProviderCreate) -> ProviderView:
    if body.kind == "codex_subscription":
        codex_disabled()
    row = Provider(kind=body.kind)
    update(row, body, request.app.state.cipher)
    async with request.app.state.db() as db:
        db.add(row)
        await db.commit()
        return view(row)


@router.patch("/{id}")
async def patch_provider(request: Request, id: str, body: ProviderUpdate) -> ProviderView:
    async with request.app.state.db() as db:
        row = await find(db, id)
        if row.kind == "codex_subscription":
            codex_disabled()
        update(row, body, request.app.state.cipher)
        await db.commit()
        await db.refresh(row)
        return view(row)


@router.delete("/{id}", status_code=204)
async def delete_provider(request: Request, id: str):
    async with request.app.state.db() as db:
        await db.delete(await find(db, id))
        await db.commit()


def connection(state, row):
    if row.kind == "codex_subscription":
        codex_disabled()
    key = state.cipher.decrypt(row.secret_enc.encode()).decode() if row.secret_enc else None
    if row.kind == "openrouter" and not key:
        raise APIError(401, "auth_failed", "Add an OpenRouter API key.")
    return row.base_url or "https://api.openai.com/v1", key or "unused"


def build_model(state, row, name):
    base, key = connection(state, row)
    return OpenAIChatModel(name, provider=OpenAIProvider(base_url=base, api_key=key, http_client=state.llm_http))


def provider_error(exc):
    if isinstance(exc, APIError):
        return exc.code, exc.message
    status = getattr(exc, "status_code", None)
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
    if status in (401, 403):
        return "auth_failed", "The provider rejected the credentials."
    if status == 429:
        return "rate_limited", "The provider rate limit was reached."
    if status == 404:
        return "model_not_found", "The provider could not find the model or endpoint."
    if isinstance(exc, ModelHTTPError) and status in (400, 422):
        text = str(exc.body).lower()
        if ("tool" in text or "function call" in text) and any(
            word in text for word in ("support", "not allowed", "not enabled", "unavailable")
        ):
            return "model_no_tools", "The selected model does not support tool calls."
    if isinstance(exc, httpx.RequestError) or type(exc).__name__ in {"APIConnectionError", "APITimeoutError"}:
        return "unreachable", "The provider could not be reached."
    return "unknown", "The provider request failed."


class ModelInfo(BaseModel):
    id: str
    label: str
    context_window: int | None = None


@router.get("/{id}/models")
async def models(request: Request, id: str) -> list[ModelInfo]:
    state = request.app.state
    async with state.db() as db:
        base, key = connection(state, await find(db, id))
    try:
        response = await state.llm_http.get(f"{base}/models", headers={"Authorization": f"Bearer {key}"})
        response.raise_for_status()
        return [
            ModelInfo(id=item["id"], label=item.get("name") or item["id"], context_window=item.get("context_length"))
            for item in response.json()["data"]
        ]
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
        code, detail = provider_error(exc)
        raise APIError(502, code, detail) from None


class ProviderReport(BaseModel):
    ok: bool
    code: str
    detail: str
    latency_ms: int


@router.post("/{id}/test")
async def test_provider(request: Request, id: str) -> ProviderReport:
    state = request.app.state
    async with state.db() as db:
        row = await find(db, id)
        name = row.default_model
    start = monotonic()
    try:
        if not name:
            raise APIError(422, "model_not_found", "Set a default model before testing.")
        agent = Agent(build_model(state, row, name), model_settings={"max_tokens": 1})
        await agent.run("Reply with OK.")
        code, detail = "ok", "Provider responded successfully."
    except Exception as exc:  # noqa: BLE001 - provider exceptions may contain credentials or request bodies
        code, detail = provider_error(exc)
    status = "ready" if code == "ok" else "needs_auth" if code == "auth_failed" else "error"
    async with state.db() as db:
        current = await db.get(Provider, id)
        if current and current.updated_at == row.updated_at and current.secret_enc == row.secret_enc:
            current.status, current.status_detail = status, code
            await db.commit()
    return ProviderReport(ok=code == "ok", code=code, detail=detail, latency_ms=int((monotonic() - start) * 1000))


class OAuthStart(BaseModel):
    auth_url: str
    state: str
    redirect_uri: str


class OAuthComplete(BaseModel):
    state: str
    callback_url: str | None = None
    code: str | None = None


@router.post("/codex/oauth/start", response_model=OAuthStart)
async def oauth_start():
    codex_disabled()


@router.post("/codex/oauth/complete", response_model=ProviderView)
async def oauth_complete(body: OAuthComplete):
    codex_disabled()
