import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal


@dataclass
class Config:
    data_dir: Path = field(default_factory=lambda: Path(os.getenv("APP_DATA_DIR", "/data")))
    static_dir: Path = Path("/app/static")
    secret_key: str | None = field(default_factory=lambda: os.getenv("APP_SECRET_KEY"), repr=False)
    mcp_token: str | None = field(default_factory=lambda: os.getenv("MCP_BEARER_TOKEN"), repr=False)
    tools_backend: Literal["exchange", "fake"] = field(
        default_factory=lambda: "fake" if os.getenv("OUTLOOK_TOOLS_BACKEND") == "fake" else "exchange"
    )
