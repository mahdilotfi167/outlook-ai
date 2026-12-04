from datetime import datetime

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict
from pydantic_ai.messages import ModelMessagesTypeAdapter
from pydantic_ai.ui.vercel_ai import VercelAIAdapter
from pydantic_ai.ui.vercel_ai.request_types import UIMessage
from sqlalchemy import select

from app.api.errors import APIError
from app.db.models import Conversation

router = APIRouter(prefix="/conversations", tags=["conversations"])


class ConversationCreate(BaseModel):
    provider_id: str | None = None
    model: str | None = None


class ConversationUpdate(ConversationCreate):
    title: str | None = None


class ConversationView(ConversationCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationView):
    messages: list[UIMessage]


async def find_conversation(db, id):
    row = await db.get(Conversation, id)
    if not row:
        raise APIError(404, "not_found", "Conversation not found.")
    return row


@router.get("")
async def conversations(request: Request) -> list[ConversationView]:
    async with request.app.state.db() as db:
        return [
            ConversationView.model_validate(row)
            for row in await db.scalars(select(Conversation).order_by(Conversation.updated_at.desc()))
        ]


@router.post("")
async def create_conversation(request: Request, body: ConversationCreate) -> ConversationView:
    async with request.app.state.db() as db:
        row = Conversation(**body.model_dump())
        db.add(row)
        await db.commit()
        return ConversationView.model_validate(row)


@router.get("/{id}")
async def conversation(request: Request, id: str) -> ConversationDetail:
    async with request.app.state.db() as db:
        row = await find_conversation(db, id)
        history = ModelMessagesTypeAdapter.validate_json(row.messages_json)
        return ConversationDetail(
            **ConversationView.model_validate(row).model_dump(),
            messages=VercelAIAdapter.dump_messages(history, sdk_version=6),
        )


@router.patch("/{id}")
async def patch_conversation(request: Request, id: str, body: ConversationUpdate) -> ConversationView:
    async with request.app.state.db() as db:
        row = await find_conversation(db, id)
        for key, value in body.model_dump(exclude_unset=True).items():
            if key != "title" or value is not None:
                setattr(row, key, value)
        await db.commit()
        await db.refresh(row)
        return ConversationView.model_validate(row)


@router.delete("/{id}", status_code=204)
async def delete_conversation(request: Request, id: str):
    async with request.app.state.db() as db:
        await db.delete(await find_conversation(db, id))
        await db.commit()
