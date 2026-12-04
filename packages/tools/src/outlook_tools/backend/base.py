from datetime import datetime
from typing import Generic, Protocol, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int | None = None
    next_offset: int | None = None
    hint: str | None = None


class Address(BaseModel):
    email: str
    name: str | None = None


class MailboxInfo(BaseModel):
    address: str
    display_name: str | None
    timezone: str
    folder_counts: dict[str, int]
    master_categories: list[str]


class FolderInfo(BaseModel):
    handle: str
    name: str
    path: str
    total: int
    unread: int
    children: list["FolderInfo"] = Field(default_factory=list)


class MessageSummary(BaseModel):
    handle: str
    subject: str
    sender: Address | None
    received_at: datetime | None
    is_read: bool
    has_attachments: bool
    conversation_handle: str | None


class AttachmentInfo(BaseModel):
    handle: str
    name: str
    content_type: str | None
    size: int | None


class MessageDetail(MessageSummary):
    body: str
    truncated: bool
    to: list[Address]
    cc: list[Address]
    sent_at: datetime | None
    categories: list[str]
    flag: str
    importance: str
    attachments: list[AttachmentInfo]
    headers: dict[str, str] | None = None


class AttachmentText(BaseModel):
    status: str
    text: str = ""
    truncated: bool = False
    reason: str | None = None


class EventInfo(BaseModel):
    handle: str
    subject: str
    start: datetime
    end: datetime
    location: str = ""
    attendees: list[Address] = Field(default_factory=list)
    body: str = ""
    busy_status: str = "Busy"


class BusySlot(BaseModel):
    start: datetime
    end: datetime
    status: str


class ContactInfo(BaseModel):
    name: str
    emails: list[str]


class InboxRule(BaseModel):
    name: str
    enabled: bool
    priority: int


class OutOfOffice(BaseModel):
    state: str
    start: datetime | None = None
    end: datetime | None = None
    internal_reply: str | None = None
    external_reply: str | None = None
    external_audience: str | None = None


class ItemResult(BaseModel):
    handle: str
    ok: bool = True
    new_handle: str | None = None
    code: str | None = None
    message: str | None = None


class BatchResult(BaseModel):
    items: list[ItemResult]


class DraftResult(BaseModel):
    handle: str
    preview: str
    sent: bool = False


class ConnectionReport(BaseModel):
    ok: bool
    code: str
    detail: str
    mailbox_name: str | None = None
    folders: int | None = None


class MailBackend(Protocol):
    async def execute(self, operation: str, **arguments: object) -> BaseModel: ...
