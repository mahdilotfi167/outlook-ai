import logging
import os

import pytest
from fastapi.testclient import TestClient
from pydantic_ai.messages import ModelRequest, ToolReturnPart, UserPromptPart

from app.agent.factory import requires_approval, trim_history
from app.api.state import bypass_ews_proxy
from app.config import Config
from app.logging import JSONFormatter
from app.main import create_app


@pytest.mark.parametrize(
    "mode,expected",
    [
        ("destructive_only", [False, False, True]),
        ("all_writes", [False, True, True]),
        ("off", [False, False, False]),
    ],
)
def test_approval_policy(mode, expected):
    assert [requires_approval(mode, risk) for risk in ("read", "write", "destructive")] == expected


def test_history_trim_preserves_original():
    content = {"items": ["old"]}
    old = ModelRequest(parts=[ToolReturnPart("list_messages", content)])
    history = [old, *(ModelRequest(parts=[UserPromptPart(str(i))]) for i in range(6))]
    result = trim_history(history)
    assert result[0].parts[0].content == "[earlier result omitted: list_messages, 1 items]"
    assert old.parts[0].content == content


def test_proxy_bypass(monkeypatch):
    monkeypatch.setenv("NO_PROXY", "localhost")
    monkeypatch.setenv("no_proxy", "localhost")
    bypass_ews_proxy("https://exchange.example.test:443/EWS/")
    assert os.environ["NO_PROXY"] == os.environ["no_proxy"] == "localhost,exchange.example.test"


def test_all_private_routes_require_session(tmp_path):
    app = create_app(Config(data_dir=tmp_path, tools_backend="fake"))
    with TestClient(app) as client:
        for path, operations in app.openapi()["paths"].items():
            if path.startswith("/api/auth/") or path == "/api/health":
                continue
            for method in operations:
                response = client.request(method, path.replace("{id}", "test").replace("{name}", "test"), json={})
                assert response.status_code == 401, (method, path, response.text)


def test_redaction():
    record = logging.LogRecord(
        "app", logging.INFO, "", 1, 'Authorization: Bearer synthetic-token, "password": "synthetic-password"', (), None
    )
    message = JSONFormatter().format(record)
    assert "synthetic-" not in message
    assert message.count("[redacted]") == 2


def test_spa_and_mcp(tmp_path):
    (tmp_path / "index.html").write_text("hello SPA")
    app = create_app(Config(data_dir=tmp_path, static_dir=tmp_path, tools_backend="fake", mcp_token="synthetic"))
    with TestClient(app) as client:
        response = client.get("/conversations/example")
        assert response.text == "hello SPA" and response.headers["cache-control"] == "no-store"
        assert client.get("/api/unknown").status_code == 404
        assert client.post("/mcp").status_code == 401
        response = client.post(
            "/mcp",
            headers={"Authorization": "Bearer synthetic", "Accept": "application/json, text/event-stream"},
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        )
        assert response.status_code == 200 and "list_messages" in response.text
