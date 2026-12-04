import ast
import json
from pathlib import Path

import pytest
from fastmcp import Client
from jsonschema import validate
from outlook_tools import RISK, ToolError, ToolRisk, build_server
from outlook_tools.backend.fake import FakeBackend
from outlook_tools.handles import HandleStore
from outlook_tools.text.html import clean_html
from outlook_tools.text.markdown import draft_html
from outlook_tools.text.persian import normalize


@pytest.mark.asyncio
async def test_mcp_catalog_and_all_reads(tmp_path):
    async with Client(build_server(backend="fake", state_dir=tmp_path)) as client:
        tools = {tool.name: tool for tool in await client.list_tools()}
        assert tools.keys() == RISK.keys()
        for name, tool in tools.items():
            assert tool.annotations.readOnlyHint == (RISK[name] == ToolRisk.READ)
            assert tool.annotations.destructiveHint == (RISK[name] == ToolRisk.DESTRUCTIVE)
            assert tool.outputSchema
        called = set()

        async def call(name, /, **kwargs):
            result = (await client.call_tool(name, kwargs)).structured_content
            validate(result, tools[name].outputSchema)
            called.add(name)
            return result

        await call("get_mailbox_info")
        await call("list_folders")
        inbox = await call("list_messages")
        assert len(json.dumps(inbox, ensure_ascii=False)) < 6500
        hits = await call("search_messages", query="بودجه 1405")
        assert hits["items"]
        message = next(item for item in hits["items"] if item["has_attachments"])["handle"]
        detail = await call("get_message", message=message)
        assert len(json.dumps(detail, ensure_ascii=False)) < 4500
        await call("get_thread", conversation=detail["conversation_handle"])
        files = await call("list_attachments", message=message)
        for attachment in files["items"]:
            text = await call("read_attachment", attachment=attachment["handle"])
            assert text["status"] == "ok", (attachment, text)
        dates = {"start": "2026-12-01T00:00:00", "end": "2026-12-04T00:00:00+03:30"}
        events = await call("list_events", **dates)
        await call("get_event", event=events["items"][0]["handle"])
        await call("get_availability", **dates)
        await call("search_contacts", query="مینا")
        await call("resolve_name", query="alex")
        await call("get_inbox_rules")
        await call("get_out_of_office")
        assert called == {name for name, risk in RISK.items() if risk == ToolRisk.READ}
        with pytest.raises(Exception, match="not_configured"):
            async with Client(build_server(lambda: None, state_dir=tmp_path)) as unconfigured:
                await unconfigured.call_tool("list_folders", {})


@pytest.mark.asyncio
async def test_writes_are_drafts_only_and_batches_isolate_failures(tmp_path):
    async with Client(build_server(backend="fake", state_dir=tmp_path)) as client:

        async def call(name, /, **kwargs):
            return (await client.call_tool(name, kwargs)).structured_content

        count = (await call("get_mailbox_info"))["folder_counts"]["sent"]
        handle = (await call("list_messages"))["items"][0]["handle"]
        result = await call("mark_read", messages=[handle, "m_invalid"])
        assert [item["ok"] for item in result["items"]] == [True, False]
        assert result["items"][1]["code"] == "unknown_handle"
        await call("set_flag", message=handle, flag="flag")
        await call("set_categories", messages=[handle], add=["Demo"])
        folder = await call("create_folder", name="Tool test")
        await call("move_messages", messages=[handle], folder=folder["handle"])
        for mode in ("reply", "reply_all", "forward"):
            draft = await call("create_reply_draft", message=handle, mode=mode, body="سلام دنیا")
            assert draft["sent"] is False
        draft = await call("create_draft", subject="Draft", body="سلام دنیا")
        assert (await call("update_draft", draft=draft["handle"], body="Updated"))["preview"] == "Updated"
        assert (await call("delete_messages", messages=[handle]))["items"][0]["ok"]
        await call("delete_folder", folder=folder["handle"])
        with pytest.raises(Exception, match="refused"):
            await call("delete_folder", folder="inbox")
        dates = {"start": "2026-12-01T08:00:00", "end": "2026-12-01T12:00:00"}
        events = await call("list_events", **dates)
        for operation in ("update_event", "delete_event"):
            with pytest.raises(Exception, match="refused"):
                await call(operation, event=events["items"][0]["handle"])
        event = await call("create_event", subject="Personal", **dates)
        await call("update_event", event=event["handle"], location="Home")
        await call("delete_event", event=event["handle"])
        assert (await call("get_mailbox_info"))["folder_counts"]["sent"] == count


def test_handles_and_optimistic_conflict(tmp_path):
    store = HandleStore(tmp_path)
    handle = store.put("one", "m", "remote", "v1")
    assert HandleStore(tmp_path).get("one", "m", handle) == ("remote", "v1")
    with pytest.raises(ToolError, match="unknown_handle"):
        store.get("two", "m", handle)
    backend = FakeBackend(store)
    item = backend.messages["0"]
    handle = backend.summary(item).handle
    item["rev"] += 1
    with pytest.raises(ToolError, match="conflict"):
        backend.set_flag(handle, "flag")


def test_text_cleaning():
    assert normalize("كيك ١۲۳") == "کیک 123"
    assert (
        clean_html(
            '<p>Hi <a href="https://example.test">link</a></p><div hidden>no</div>'
            "<script>no</script><blockquote>old</blockquote>"
        )
        == "Hi link (https://example.test)"
    )
    assert "old" in clean_html("<blockquote>old</blockquote>", include_quoted=True)
    assert 'dir="rtl"' in draft_html("سلام دنیا", "markdown")
    assert "dir=" not in draft_html("English paragraph", "markdown")
    assert "<script>" not in draft_html("<script>no</script>", "markdown")


def test_no_sending_calls():
    forbidden = {"send", "send_and_save", "reply", "reply_all", "forward", "bulk_send", "soft_delete"}
    source = Path(__file__).parents[1] / "src/outlook_tools"
    for path in source.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                assert node.func.attr not in forbidden, f"{path}:{node.lineno}"
                for keyword in node.keywords:
                    allowed = {
                        "message_disposition": "SAVE_ONLY",
                        "send_meeting_invitations": "SEND_TO_NONE",
                        "send_meeting_invitations_or_cancellations": "SEND_TO_NONE",
                        "send_meeting_cancellations": "SEND_TO_NONE",
                        "delete_type": "MOVE_TO_DELETED_ITEMS",
                    }
                    if keyword.arg in allowed:
                        assert isinstance(keyword.value, ast.Name) and keyword.value.id == allowed[keyword.arg]


@pytest.mark.asyncio
async def test_exchange_retries_throttling_once_and_locks_out_401(tmp_path, monkeypatch):
    from exchangelib import errors
    from outlook_tools import ExchangeSettings
    from outlook_tools.backend.exchange import ExchangeBackend

    settings = ExchangeSettings(server="ews.example.test", email="lock@example.test", username="lock", password="test")
    backend = ExchangeBackend(HandleStore(tmp_path), settings)
    calls = []

    def throttled():
        calls.append("busy")
        raise errors.ErrorServerBusy("busy", back_off=0)

    monkeypatch.setattr(backend, "_authenticated", True)
    monkeypatch.setattr(backend, "folders", throttled)
    with pytest.raises(ToolError, match="throttled"):
        await backend.execute("folders")
    assert calls == ["busy", "busy"]

    def denied():
        calls.append("401")
        raise errors.UnauthorizedError("sensitive server diagnostic")

    monkeypatch.setattr(backend, "folders", denied)
    for _ in range(2):
        with pytest.raises(ToolError, match="auth_failed") as result:
            await backend.execute("folders")
        assert "sensitive" not in str(result.value)
    assert calls.count("401") == 1
