# These declarations supply signatures and docstrings; server.py registers wrappers as the implementations.
# pyright: reportReturnType=false
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from ..backend.base import (
    AttachmentInfo,
    AttachmentText,
    BatchResult,
    BusySlot,
    ContactInfo,
    DraftResult,
    EventInfo,
    FolderInfo,
    InboxRule,
    ItemResult,
    MailboxInfo,
    MessageDetail,
    MessageSummary,
    OutOfOffice,
    Page,
)

Limit = Annotated[int, Field(ge=1, le=50)]
Offset = Annotated[int, Field(ge=0)]
BodyCap = Annotated[int, Field(ge=1, le=6000)]
Handles = Annotated[list[str], Field(min_length=1, max_length=50)]
Keyword = Annotated[str, Field(min_length=1, max_length=500)]
BodyFormat = Literal["markdown", "plain"]


def get_mailbox_info() -> MailboxInfo:
    """Get the mailbox address, display name, time zone, folder counts and master categories. Use list_folders for paths and handles."""


def list_folders() -> Page[FolderInfo]:
    """Discover the folder tree, including total and unread counts. Use its handles or paths in message and folder tools."""


def list_messages(
    folder: str = "inbox",
    unread: bool | None = None,
    flagged: bool | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
    sender: str | None = None,
    category: str | None = None,
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[MessageSummary]:
    """Browse one folder newest first without fetching bodies. Use a folder handle, alias such as inbox, or a path. Filters combine; sender is an email address. Dates are local or offset-aware. Follow next_offset to page."""


def search_messages(
    query: Keyword, folder: str | None = None, limit: Limit = 20, offset: Offset = 0
) -> Page[MessageSummary]:
    """Find messages by keyword, newest first. Searches subject, body and sender; Exchange indexing can affect results. Tries both original and normalized Persian forms, e.g. بودجه ۱۴۰۵. Omit folder to search across mail folders. Returns summaries; use get_message for text."""


def get_message(
    message: str, include_quoted: bool = False, include_headers: bool = False, max_chars: BodyCap = 6000
) -> MessageDetail:
    """Read one message by handle as clean text, with addressing, attachment metadata and a conversation handle. Quoted replies are trimmed by default. Request headers for troubleshooting. A truncated result reached max_chars."""


def get_thread(conversation: str, limit: Limit = 20, offset: Offset = 0) -> Page[MessageSummary]:
    """List messages in one conversation oldest first using conversation_handle from a message. Use get_message on selected results for full text."""


def list_attachments(message: str, limit: Limit = 20, offset: Offset = 0) -> Page[AttachmentInfo]:
    """Get attachment names, MIME types, sizes and handles for a message without downloading content."""


def read_attachment(attachment: str, rows_per_sheet: Annotated[int, Field(ge=1, le=100)] = 20) -> AttachmentText:
    """Extract up to 8,000 characters from a PDF text layer, DOCX, XLSX, TXT, CSV or EML attachment by handle. XLSX uses the first rows_per_sheet rows. Files over 10 MB and scanned or unsupported files return a reason."""


def list_events(start: datetime, end: datetime, limit: Limit = 20, offset: Offset = 0) -> Page[EventInfo]:
    """List calendar occurrences in a time window, expanding recurrence. Times may be local or ISO-8601 with offsets. Use get_availability for free/busy without event details."""


def get_event(event: str) -> EventInfo:
    """Read one event's detail by the handle from list_events, including attendees and body."""


def get_availability(start: datetime, end: datetime, limit: Limit = 20, offset: Offset = 0) -> Page[BusySlot]:
    """Get the mailbox owner's free/busy slots in a local or offset-aware time window without exposing event subjects."""


def search_contacts(query: Keyword, limit: Limit = 20, offset: Offset = 0) -> Page[ContactInfo]:
    """Search personal contacts by name or email. Use resolve_name for people in the Exchange directory."""


def resolve_name(query: Keyword, limit: Limit = 20, offset: Offset = 0) -> Page[ContactInfo]:
    """Look up an Exchange directory name or partial email address and return matching names and addresses."""


def get_inbox_rules(limit: Limit = 20, offset: Offset = 0) -> Page[InboxRule]:
    """List inbox rules by priority with names and enabled state. This is read-only."""


def get_out_of_office() -> OutOfOffice:
    """Read automatic reply state, scheduled times, reply text and external audience."""


def mark_read(messages: Handles, read: bool = True) -> BatchResult:
    """Mark up to 50 message handles read, or unread with read=false. Returns a result for each handle."""


def set_flag(message: str, flag: Literal["flag", "complete", "clear"]) -> ItemResult:
    """Flag one message for follow-up, complete its flag, or clear the flag. Returns its handle and status."""


def set_categories(messages: Handles, add: list[str] | None = None, remove: list[str] | None = None) -> BatchResult:
    """Add or remove category names on up to 50 message handles while preserving other categories. Returns per-item results."""


def move_messages(messages: Handles, folder: str) -> BatchResult:
    """Move up to 50 messages to a folder by alias, path or handle. Prefer delete_messages for trash. Returns per-item results and new handles if IDs change."""


def delete_messages(messages: Handles) -> BatchResult:
    """Move up to 50 messages to Deleted Items. Returns a result for each handle; permanent deletion is unavailable."""


def create_folder(name: Keyword, parent: str = "/") -> FolderInfo:
    """Create a mail folder with one name under a parent alias, path or handle. Use '/' for the mailbox root. Returns the new folder's path and handle."""


def delete_folder(folder: str) -> ItemResult:
    """Move a custom folder and its contents to Deleted Items. Protected folders such as Inbox or Drafts are refused."""


def create_draft(
    subject: str,
    body: str,
    to: list[str] | None = None,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    body_format: BodyFormat = "markdown",
    attachments: Handles | None = None,
) -> DraftResult:
    """Save a new unsent draft. Recipients are email addresses; attachments are existing attachment handles. Body is Markdown or plain text. Returns a draft handle, preview and sent=false."""


def create_reply_draft(
    message: str,
    mode: Literal["reply", "reply_all", "forward"],
    body: str,
    to: list[str] | None = None,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    body_format: BodyFormat = "markdown",
) -> DraftResult:
    """Save an unsent reply, reply-all or forward for a message handle. Supply only the new text above the original. Recipient overrides are for forwards only. Returns a draft handle and sent=false."""


def update_draft(
    draft: str,
    subject: str | None = None,
    body: str | None = None,
    to: list[str] | None = None,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    body_format: BodyFormat = "markdown",
    attachments: list[str] | None = None,
) -> DraftResult:
    """Edit an unsent draft by handle. Omitted fields are preserved; an empty recipient or attachment list clears that field. Returns the draft handle, preview and sent=false."""


def create_event(subject: Keyword, start: datetime, end: datetime, location: str = "", body: str = "") -> EventInfo:
    """Create a personal calendar event with no attendees or invitations. Times may be local or offset-aware. Returns the event and its handle."""


def update_event(
    event: str,
    subject: Keyword | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
    location: str | None = None,
    body: str | None = None,
) -> EventInfo:
    """Edit a personal event by handle, preserving omitted fields. Events with other attendees are refused."""


def delete_event(event: str) -> ItemResult:
    """Move a personal calendar event to Deleted Items. Events with other attendees are refused and no cancellations are sent."""
