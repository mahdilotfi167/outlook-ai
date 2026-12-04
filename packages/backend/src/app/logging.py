import json
import logging
import os
import re

_SECRET = re.compile(
    r"""(?ix) ( ["']? (?:authorization|api_key|password|access_token|refresh_token) ["']? \s*[:=]\s* )
    (?: "[^"\r\n]*" | '[^'\r\n]*' | (?:Bearer|Basic)\s+[^\s,;}]+ | [^\s,;}]+ )"""
)


class JSONFormatter(logging.Formatter):
    def format(self, record):
        return json.dumps(
            {
                "level": record.levelname,
                "logger": record.name,
                "message": _SECRET.sub(r"\1[redacted]", record.getMessage()),
            }
        )


def configure_logging():
    level = os.getenv("APP_LOG_LEVEL", "info").upper()
    for name in ("app", "uvicorn", "uvicorn.error"):
        logger = logging.getLogger(name)
        handler = logging.StreamHandler()
        handler.setFormatter(JSONFormatter())
        logger.handlers[:] = [handler]
        logger.setLevel(level)
        logger.propagate = False
    # Access URLs and client diagnostics can include upstream input or credentials.
    for name in ("uvicorn.access", "httpx", "httpx2", "httpcore", "httpcore2", "openai"):
        logging.getLogger(name).setLevel(logging.WARNING if name == "uvicorn.access" else logging.ERROR)
