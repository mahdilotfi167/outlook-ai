import json

import pytest
from fastapi.testclient import TestClient
from pydantic_ai.models.test import TestModel

from app.config import Config
from app.main import create_app
from app.security.crypto import load_cipher


@pytest.fixture
def client(tmp_path):
    with TestClient(
        create_app(
            Config(data_dir=tmp_path, static_dir=tmp_path, tools_backend="fake"),
            model_factory=lambda *_: TestModel(call_tools=["list_messages"]),
        )
    ) as client:
        yield client


def login(client):
    response = client.post("/api/auth/setup", json={"password": "synthetic-password"})
    assert response.status_code == 204, response.text
    assert "HttpOnly" in response.headers["Set-Cookie"]


def test_auth(client):
    assert client.get("/api/auth/me").json() == {"authenticated": False, "setup_required": True}
    assert client.get("/api/providers").status_code == 401
    login(client)
    assert client.get("/api/auth/me").json() == {"authenticated": True, "setup_required": False}
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/tools").status_code == 401


def test_crypto(tmp_path):
    encrypted = load_cipher(tmp_path, None).encrypt(b"secret")
    assert load_cipher(tmp_path, None).decrypt(encrypted) == b"secret"
    assert (tmp_path / "secret.key").stat().st_mode & 0o777 == 0o600


def test_chat(client):
    login(client)
    provider = client.post(
        "/api/providers",
        json={"name": "Mock", "kind": "openai_compatible", "default_model": "test", "api_key": "synthetic-key"},
    ).json()
    assert provider["has_secret"] and "synthetic-key" not in str(provider)
    chat_id = client.post("/api/conversations", json={"provider_id": provider["id"]}).json()["id"]
    response = client.post(
        "/api/chat",
        json={
            "id": chat_id,
            "messages": [{"id": "turn-1", "role": "user", "parts": [{"type": "text", "text": "List messages"}]}],
        },
    )
    assert response.status_code == 200, response.text
    chunks = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: {")]
    assert any(chunk["type"] == "tool-output-available" for chunk in chunks), response.text
    assert any(chunk["type"] == "text-delta" for chunk in chunks), response.text
    detail = client.get(f"/api/conversations/{chat_id}")
    assert detail.status_code == 200, detail.text
    roles = [message["role"] for message in detail.json()["messages"]]
    assert roles.count("user") == 1 and "assistant" in roles


@pytest.mark.parametrize("approved", [True, False])
def test_approval(tmp_path, approved):
    with TestClient(
        create_app(
            Config(data_dir=tmp_path, tools_backend="fake"),
            model_factory=lambda *_: TestModel(call_tools=["delete_messages"]),
        )
    ) as client:
        login(client)
        provider = client.post(
            "/api/providers", json={"name": "Mock", "kind": "openai_compatible", "default_model": "test"}
        ).json()
        chat_id = client.post("/api/conversations", json={"provider_id": provider["id"]}).json()["id"]
        detail_url = f"/api/conversations/{chat_id}"
        first = client.post(
            "/api/chat",
            json={
                "id": chat_id,
                "messages": [{"id": "turn-1", "role": "user", "parts": [{"type": "text", "text": "Delete demo"}]}],
            },
        )
        assert '"type":"tool-approval-request"' in first.text, first.text
        messages = client.get(detail_url).json()["messages"]
        part = messages[-1]["parts"][-1]
        assert part["state"] == "approval-requested"
        part["state"] = "approval-responded"
        part["approval"]["approved"] = approved
        second = client.post("/api/chat", json={"id": chat_id, "messages": messages})
        expected = "tool-output-available" if approved else "tool-output-denied"
        assert f'"type":"{expected}"' in second.text, second.text
        assert [m["role"] for m in client.get(detail_url).json()["messages"]].count("user") == 1
