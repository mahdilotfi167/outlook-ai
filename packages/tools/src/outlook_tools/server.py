from collections.abc import Callable
from functools import wraps
from pathlib import Path

from fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .backend.exchange import ExchangeBackend
from .backend.fake import FakeBackend
from .errors import ToolError
from .handles import HandleStore
from .registry import RISK, ToolRisk
from .settings import ExchangeSettings
from .tools import catalog


def build_server(
    settings: ExchangeSettings | Callable[[], ExchangeSettings | None] | None = None,
    *,
    backend: str = "exchange",
    state_dir: Path = Path("data"),
) -> FastMCP:
    if backend not in ("exchange", "fake"):
        raise ValueError("Backend must be exchange or fake")
    server = FastMCP("Outlook Mail Tools", mask_error_details=True)
    store = HandleStore(state_dir)
    current = None
    previous = None

    def adapter():
        nonlocal current, previous
        config = settings() if callable(settings) else settings
        if config is None and (backend == "exchange" or callable(settings)):
            raise ToolError("not_configured", "Configure a mailbox before using Outlook tools.")
        if current is None or config != previous:
            current = FakeBackend(store, config) if backend == "fake" else ExchangeBackend(store, config)
            previous = config.model_copy() if config is not None else None
        return current

    def register(spec, risk):
        @wraps(spec)
        async def run(**arguments):
            return await adapter().execute(spec.__name__, **arguments)

        server.tool(
            run,
            title=spec.__name__.replace("_", " ").capitalize(),
            annotations=ToolAnnotations(
                readOnlyHint=risk == ToolRisk.READ,
                destructiveHint=risk == ToolRisk.DESTRUCTIVE,
                idempotentHint=risk == ToolRisk.READ,
                openWorldHint=backend == "exchange",
            ),
        )

    for name, risk in RISK.items():
        register(getattr(catalog, name), risk)
    return server
