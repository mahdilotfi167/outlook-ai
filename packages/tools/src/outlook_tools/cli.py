import argparse
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import anyio
from fastmcp import Client

from . import RISK, ConnectionReport, build_server, check_connection
from .settings import load_settings


async def catalog():
    with TemporaryDirectory() as directory:
        async with Client(build_server(state_dir=Path(directory))) as client:
            return [
                dict(tool.model_dump(mode="json", exclude_none=True), risk=RISK[tool.name])
                for tool in await client.list_tools()
            ]


def main():
    parser = argparse.ArgumentParser(prog="outlook-tools")
    subcommands = parser.add_subparsers(dest="command", required=True)
    serve = subcommands.add_parser("serve")
    serve.add_argument("--transport", choices=("stdio", "http"), default="stdio")
    serve.add_argument("--fake", action="store_true")
    serve.add_argument("--port", type=int, default=8000)
    subcommands.add_parser("check")
    subcommands.add_parser("catalog")
    args = parser.parse_args()
    if args.command == "catalog":
        print(json.dumps(anyio.run(catalog), indent=2, ensure_ascii=False))
        return 0
    if args.command == "check":
        settings = load_settings()
        result = (
            check_connection(settings)
            if settings
            else ConnectionReport(
                ok=False, code="not_configured", detail="Set EWS_SERVER, EWS_EMAIL, EWS_USERNAME and EWS_PASSWORD."
            )
        )
        print(result.model_dump_json())
        return 0 if result.ok else 1
    backend = "fake" if args.fake or os.getenv("OUTLOOK_TOOLS_BACKEND") == "fake" else "exchange"
    server = build_server(
        load_settings() if backend == "exchange" else None,
        backend=backend,
        state_dir=Path(os.getenv("APP_DATA_DIR", "data")),
    )
    options = {"host": "127.0.0.1", "port": args.port} if args.transport == "http" else {}
    server.run(transport=args.transport, show_banner=False, **options)
    return 0
