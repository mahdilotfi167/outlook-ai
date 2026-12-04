import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app


@pytest.mark.parametrize("kind", ["openai_compatible", "openrouter"])
def test_provider_requests(tmp_path, kind):
    def upstream(request):
        assert request.headers["authorization"] == "Bearer synthetic-key"
        if request.url.path.endswith("/models"):
            return httpx.Response(200, json={"data": [{"id": "example"}]})
        body = json.loads(request.content)
        completion = {
            "id": "mock",
            "object": "chat.completion",
            "created": 1,
            "model": "example",
            "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": "OK"}}],
        }
        if body.get("stream"):
            completion["object"] = "chat.completion.chunk"
            completion["choices"][0]["delta"] = completion["choices"][0].pop("message")
            return httpx.Response(
                200,
                text=f"data: {json.dumps(completion)}\n\ndata: [DONE]\n\n",
                headers={"Content-Type": "text/event-stream"},
            )
        return httpx.Response(200, json=completion)

    app = create_app(Config(data_dir=tmp_path, tools_backend="fake"), http_transport=httpx.MockTransport(upstream))
    with TestClient(app) as client:
        client.post("/api/auth/setup", json={"password": "synthetic-password"})
        provider = client.post(
            "/api/providers",
            json={
                "name": "Mock",
                "kind": kind,
                "api_key": "synthetic-key",
                "base_url": "https://example.test/v1",
                "default_model": "example",
            },
        ).json()
        path = f"/api/providers/{provider['id']}"
        assert client.get(path + "/models").json()[0]["id"] == "example"
        assert client.post(path + "/test").json()["ok"]
        conversation = client.post("/api/conversations", json={"provider_id": provider["id"]}).json()
        response = client.post(
            "/api/chat",
            json={
                "id": conversation["id"],
                "messages": [{"id": "hello", "role": "user", "parts": [{"type": "text", "text": "Hello"}]}],
            },
        )
        assert '"type":"text-delta"' in response.text, response.text
