from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
import pytest_asyncio
from fastmcp import Client
from outlook_tools import build_server
from outlook_tools.settings import load_settings


@pytest_asyncio.fixture(params=["fake", pytest.param("exchange", marks=pytest.mark.live)])
async def backend(request, tmp_path):
    settings = None
    if request.param == "exchange":
        if request.config.option.markexpr.strip() != "live":
            pytest.skip("Use -m live to opt into Exchange tests.")
        settings = load_settings()
        if settings is None:
            pytest.skip("No Exchange test mailbox settings configured.")
    async with Client(build_server(settings, backend=request.param, state_dir=tmp_path)) as client:

        async def call(operation, **arguments):
            return (await client.call_tool(operation, arguments)).structured_content

        yield call


def sent_count(info):
    return info["folder_counts"]["sent"]


@pytest.mark.asyncio
async def test_mailbox_roundtrip(backend):
    info = await backend("get_mailbox_info")
    assert info["address"]
    assert (await backend("list_folders"))["items"]
    inbox = await backend("list_messages", limit=2)
    assert len(inbox["items"]) <= 2
    if inbox["items"]:
        message = await backend("get_message", message=inbox["items"][0]["handle"])
        assert isinstance(message["body"], str)
    if info["address"].endswith("@example.test"):
        assert (await backend("search_messages", query="بودجه 1405"))["items"]

    start = datetime.now(ZoneInfo(info["timezone"])) + timedelta(days=1)
    end = start + timedelta(hours=1)
    before = sent_count(info)
    folder = draft = event = None
    try:
        folder = await backend("create_folder", name="__outlook_ai_test__")
        draft = await backend("create_draft", subject="Outlook tools contract", body="سلام دنیا")
        assert draft["sent"] is False
        assert (await backend("update_draft", draft=draft["handle"], body="Updated"))["preview"] == "Updated"
        moved = await backend("move_messages", messages=[draft["handle"], "m_unknown"], folder=folder["handle"])
        assert [item["ok"] for item in moved["items"]] == [True, False]
        draft["handle"] = moved["items"][0]["new_handle"] or draft["handle"]
        event = await backend("create_event", subject="Tools contract", start=start.isoformat(), end=end.isoformat())
        assert not event["attendees"]
        assert (await backend("get_event", event=event["handle"]))["subject"] == "Tools contract"
    finally:
        if event:
            await backend("delete_event", event=event["handle"])
        if draft:
            assert (await backend("delete_messages", messages=[draft["handle"]]))["items"][0]["ok"]
        if folder:
            await backend("delete_folder", folder=folder["path"])
        assert sent_count(await backend("get_mailbox_info")) == before
