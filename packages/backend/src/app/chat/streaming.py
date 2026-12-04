import json
import logging
from datetime import UTC, datetime

import anyio
from fastapi import APIRouter, Request, Response
from pydantic_ai import Agent, UsageLimits
from pydantic_ai.messages import ModelMessagesTypeAdapter, ModelResponse
from pydantic_ai.ui.vercel_ai import VercelAIAdapter
from pydantic_ai.ui.vercel_ai.request_types import SubmitMessage
from pydantic_ai.ui.vercel_ai.response_types import ErrorChunk, MessageMetadataChunk
from sse_starlette import EventSourceResponse, ServerSentEvent

from app.agent.factory import build_agent
from app.api.conversations import find_conversation
from app.api.errors import APIError
from app.api.providers import find, provider_error
from app.api.state import get_settings, setting
from app.db.models import Conversation, Provider

router = APIRouter()
logger = logging.getLogger(__name__)


class ChatRequest(SubmitMessage):
    provider_id: str | None = None
    model: str | None = None


@router.post("/chat", responses={200: {"content": {"text/event-stream": {}}}}, response_class=Response)
async def chat(request: Request, response: Response, body: ChatRequest):
    state = request.app.state
    settings = await get_settings(request)
    disabled = await setting(request, "disabled_tools", default={})
    if body.id in state.active_chats:
        raise APIError(409, "chat_busy", "This conversation already has an active run.")
    state.active_chats.add(body.id)
    try:
        async with state.db() as db:
            row = await find_conversation(db, body.id)
            provider_id = body.provider_id or row.provider_id or settings.default_provider_id
            if not provider_id:
                raise APIError(422, "provider_required", "Select a provider first.")
            provider = await find(db, provider_id)
            name = body.model or (row.model if row.provider_id in (None, provider_id) else None)
            name = name or settings.default_model or provider.default_model
            if not name:
                raise APIError(422, "model_not_found", "Select a model first.")
            history = ModelMessagesTypeAdapter.validate_json(row.messages_json)
        model = state.model_factory(state, provider, name)
        agent = build_agent(model, state, settings, disabled)
    except BaseException:
        state.active_chats.discard(body.id)
        raise

    async def persist(messages, title=None):
        for message in messages[len(history) :]:
            if isinstance(message, ModelResponse):
                message.metadata = {
                    **(message.metadata or {}),
                    "createdAt": message.timestamp.isoformat(),
                    "model": name,
                    "provider": provider.name,
                }
        serialized = ModelMessagesTypeAdapter.dump_json(messages).decode()
        async with state.db() as db:
            current = await db.get(Conversation, body.id)
            if current:
                current.messages_json = serialized
                current.provider_id, current.model = provider_id, name
                if title and current.title == "New chat":
                    current.title = title
                await db.commit()

    async def complete(result):
        messages_to_save = result.all_messages()
        await persist(messages_to_save)
        if (
            isinstance(result.output, str)
            and row.title == "New chat"
            and not any(
                existing.role == "assistant" and any(part.type == "text" for part in existing.parts)
                for existing in VercelAIAdapter.dump_messages(history, sdk_version=6)
            )
        ):
            try:
                prompt = next(
                    (p.content for m in messages_to_save for p in m.parts if p.part_kind == "user-prompt"), ""
                )
                with anyio.fail_after(10):
                    result_title = await Agent(model, model_settings={"max_tokens": 30}).run(
                        f"Give only a 3–6 word title in the user's language for this request:\n{str(prompt)[:1000]}"
                    )
                title = result_title.output.strip()
                if 3 <= len(title.split()) <= 6:
                    await persist(messages_to_save, title[:150])
            except Exception as exc:  # noqa: BLE001 - a title must not be required for a successful chat
                logger.debug("Title unavailable (%s)", type(exc).__name__)

    async def cancel(error):
        await persist(error.all_messages())

    async def events():
        try:
            # Retry only before any model output or tool call can have reached the client.
            for attempt in range(2):
                emitted_output = False
                retry = False
                adapter = VercelAIAdapter(agent, body, sdk_version=6, manage_message_history="server")
                stream = adapter.build_event_stream()
                framing = []

                async def safe_error(exc):
                    nonlocal retry
                    code, detail = provider_error(exc)
                    retry = code == "rate_limited" and attempt == 0 and not emitted_output  # noqa: B023
                    if not retry:
                        if code == "auth_failed":
                            async with state.db() as db:
                                current = await db.get(Provider, provider_id)
                                if current and current.secret_enc == provider.secret_enc:
                                    current.status, current.status_detail = "needs_auth", code
                                    await db.commit()
                        yield ErrorChunk(error_text=json.dumps({"code": code, "message": detail}))

                stream.on_error = safe_error
                # The adapter's stream instance owns transformation; inject the per-attempt error handler.
                adapter.build_event_stream = lambda stream=stream: stream
                async for chunk in adapter.run_stream(
                    message_history=history,
                    on_complete=complete,
                    on_cancel=cancel,
                    usage_limits=UsageLimits(request_limit=25),
                ):
                    if retry:
                        continue
                    if not emitted_output and chunk.type in {"start", "start-step", "finish", "finish-step"}:
                        framing.append(chunk)
                        continue
                    emitted_output = True
                    for pending in framing:
                        yield {"data": pending.model_dump_json(by_alias=True, exclude_none=True)}
                    framing.clear()
                    if isinstance(chunk, MessageMetadataChunk):
                        chunk.message_metadata = {
                            **(chunk.message_metadata or {}),
                            "createdAt": datetime.now(UTC).isoformat(),
                            "model": name,
                            "provider": provider.name,
                        }
                    if chunk.type != "done":
                        yield {"data": chunk.model_dump_json(by_alias=True, exclude_none=True)}
                if not retry:
                    for pending in framing:
                        yield {"data": pending.model_dump_json(by_alias=True, exclude_none=True)}
                    break
                await anyio.sleep(1)
            yield {"data": "[DONE]"}
        finally:
            state.active_chats.discard(body.id)

    headers = dict(response.headers)
    headers.update({"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "x-vercel-ai-ui-message-stream": "v1"})
    return EventSourceResponse(
        events(), headers=headers, ping=15, ping_message_factory=lambda: ServerSentEvent(comment="keep-alive")
    )
