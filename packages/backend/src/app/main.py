import asyncio
import hmac
import os
import re
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
from fastapi import APIRouter, Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException

from app.api import auth, conversations, providers
from app.api import state as state_api
from app.api.errors import APIError, handle_error
from app.chat import streaming
from app.config import Config
from app.db.engine import migrate, open_database
from app.db.models import Mailbox
from app.fake_tools import RISK, build_fake
from app.logging import configure_logging
from app.security.crypto import load_cipher
from app.security.sessions import require_auth

VERSION = "0.1.0"


class Features(BaseModel):
    codex: bool = False
    mcp: bool


class Health(BaseModel):
    status: str = "ok"
    version: str = VERSION
    features: Features


class BearerGate:
    def __init__(self, app, token):
        self.app = app
        self.expected = f"Bearer {token}".encode()

    async def __call__(self, scope, receive, send):
        values = [value for key, value in scope.get("headers", ()) if key == b"authorization"]
        if len(values) != 1 or not hmac.compare_digest(values[0], self.expected):
            await JSONResponse(
                {"error": {"code": "unauthenticated", "message": "Bearer token required."}},
                401,
                headers={"WWW-Authenticate": "Bearer"},
            )(scope, receive, send)
            return
        await self.app(scope, receive, send)


def create_app(config: Config | None = None, *, model_factory=providers.build_model, http_transport=None) -> FastAPI:
    config = config or Config()

    @asynccontextmanager
    async def lifespan(app):
        configure_logging()
        if int(os.getenv("WEB_CONCURRENCY", "1")) > 1:
            raise RuntimeError("The backend requires a single worker.")
        config.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        path = config.data_dir / "app.db"
        await asyncio.to_thread(migrate, path)
        state = app.state
        state.cipher = load_cipher(config.data_dir, config.secret_key)
        engine, state.db = open_database(path)
        async with AsyncExitStack() as stack:
            stack.push_async_callback(engine.dispose)
            state.llm_http = await stack.enter_async_context(
                httpx.AsyncClient(
                    timeout=60,
                    transport=http_transport,
                    trust_env=True,
                    headers={"X-Title": "Outlook AI"},
                )
            )
            async with state.db() as db:
                state.mailbox = await db.get(Mailbox, "mailbox")
                if not state.mailbox and all(
                    os.getenv(f"EWS_{field}") for field in ("SERVER", "EMAIL", "USERNAME", "PASSWORD")
                ):
                    state.mailbox = Mailbox(
                        id="mailbox",
                        server=os.environ["EWS_SERVER"],
                        email=os.environ["EWS_EMAIL"],
                        username=os.environ["EWS_USERNAME"],
                        auth=os.getenv("EWS_AUTH", "ntlm"),
                        timezone=os.getenv("EWS_TIMEZONE", "Asia/Tehran"),
                        verify_tls=True,
                        password_enc=state.cipher.encrypt(os.environ["EWS_PASSWORD"].encode()).decode(),
                    )
                    db.add(state.mailbox)
                    await db.commit()
                if state.mailbox:
                    state_api.bypass_ews_proxy(state.mailbox.server)
            state.mailbox_lock = asyncio.Lock()
            state.settings_lock = asyncio.Lock()
            state.login_attempts = {}
            state.active_chats = set()
            state.model_factory = model_factory
            configure_tools(state, config)
            if config.mcp_token:
                mcp = state.server.http_app(path="/mcp", stateless_http=True)
                state.mcp = BearerGate(mcp, config.mcp_token)
                await stack.enter_async_context(mcp.lifespan(mcp))
            yield

    app = FastAPI(
        title="Outlook AI", version=VERSION, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
    )
    app.add_exception_handler(APIError, handle_error)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _error):
        return JSONResponse({"error": {"code": "invalid_argument", "message": "The request body is invalid."}}, 422)

    @app.exception_handler(HTTPException)
    async def http_error(_request, error):
        code = "not_found" if error.status_code == 404 else "http_error"
        return JSONResponse({"error": {"code": code, "message": str(error.detail)}}, error.status_code)

    @app.get("/api/health")
    async def health() -> Health:
        return Health(features=Features(mcp=bool(config.mcp_token)))

    app.include_router(auth.router, prefix="/api")
    secured = APIRouter(prefix="/api", dependencies=[Depends(require_auth)])
    for router in (state_api.router, providers.router, conversations.router, streaming.router):
        secured.include_router(router)
    app.include_router(secured)

    if config.mcp_token:
        app.add_middleware(McpDispatch, state=app.state)

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.split("/", 1)[0] in {"api", "mcp"}:
            raise HTTPException(404)
        root = config.static_dir.resolve()
        file = (root / path).resolve()
        if not file.is_relative_to(root):
            raise HTTPException(404)
        if path and file.is_file():
            cache = (
                "public, max-age=31536000, immutable"
                if (path.startswith("assets/") and re.search(r"-[A-Za-z0-9_-]{8,}\.", file.name))
                else "no-store"
            )
            return FileResponse(file, headers={"Cache-Control": cache})
        if path.startswith("assets/") or not (root / "index.html").is_file():
            raise HTTPException(404)
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-store"})

    return app


class McpDispatch:
    def __init__(self, app, state):
        self.app, self.state = app, state

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"] in {"/mcp", "/mcp/"}:
            await self.state.mcp({**scope, "path": "/mcp"}, receive, send)
        else:
            await self.app(scope, receive, send)


def configure_tools(state, config):
    try:
        import outlook_tools
    except ModuleNotFoundError as exc:
        if exc.name != "outlook_tools" and not (
            config.tools_backend == "fake" and (exc.name or "").startswith("outlook_tools.")
        ):
            raise
        if config.tools_backend == "fake":
            state.server, state.risk = build_fake(), RISK
        else:
            from fastmcp import FastMCP

            state.server, state.risk = FastMCP("Outlook tools unavailable"), {}
        state.check_mailbox = lambda: state_api.ConnectionReport(
            ok=False, code="not_configured", detail="Exchange tools are not installed."
        )
        return

    def settings_provider():
        row = state.mailbox
        if not row or not state_api.mailbox_view(row).configured:
            return None
        return outlook_tools.ExchangeSettings(
            **{name: getattr(row, name) for name in state_api.MailboxFields.model_fields},
            password=state.cipher.decrypt(row.password_enc.encode()).decode(),
        )

    def check_mailbox():
        settings = settings_provider()
        if settings is None:
            return state_api.ConnectionReport(ok=False, code="not_configured", detail="Configure the mailbox first.")
        result = outlook_tools.check_connection(settings)
        # Upstream exception detail is not safe to relay to the browser verbatim.
        return state_api.ConnectionReport(
            ok=result.ok,
            code=result.code,
            detail="Mailbox connected." if result.ok else "Mailbox connection failed.",
            mailbox_name=getattr(result, "mailbox_name", None),
            folders=getattr(result, "folders", None),
        )

    state.server = outlook_tools.build_server(
        settings_provider if config.tools_backend == "exchange" else None,
        backend=config.tools_backend,
        state_dir=config.data_dir,
    )
    state.risk = outlook_tools.RISK
    state.check_mailbox = check_mailbox


app = create_app()
