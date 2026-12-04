import json
import os
import ssl
from datetime import date, datetime, time
from hashlib import sha256
from threading import Lock
from typing import Any
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import anyio
import requests
from exchangelib import (
    BASIC,
    DELEGATE,
    NTLM,
    Account,
    CalendarItem,
    Configuration,
    Credentials,
    EWSDateTime,
    FileAttachment,
    HTMLBody,
    Message,
    Q,
    errors,
)
from exchangelib.extended_properties import Flag
from exchangelib.folders import Folder
from exchangelib.folders.collections import FolderCollection
from exchangelib.items.base import MOVE_TO_DELETED_ITEMS, NEVER_OVERWRITE, SAVE_ONLY, SEND_TO_NONE
from exchangelib.protocol import Protocol
from exchangelib.version import EXCHANGE_2013

from ..errors import ToolError
from ..text.extract import MAX_BYTES, extract, unsupported
from ..text.html import clean_html, clean_plain
from ..text.markdown import draft_html
from ..text.persian import variants
from .base import (
    Address,
    AttachmentInfo,
    BusySlot,
    ConnectionReport,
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
from .common import batch, local, page, window

Message.register("follow_up_flag", Flag)
SUMMARY = ("subject", "sender", "datetime_received", "is_read", "has_attachments", "conversation_id")
ALIASES = {
    "inbox": "inbox",
    "drafts": "drafts",
    "sent": "sent",
    "deleted": "trash",
    "junk": "junk",
    "archive": "archive_msg_folder_root",
}
CONFLICT = (
    errors.ErrorInvalidChangeKey,
    errors.ErrorIrresolvableConflict,
    errors.ErrorStaleObject,
    errors.ErrorChangeKeyRequiredForWriteOperations,
    errors.ErrorFolderExists,
)
SEARCH_FALLBACK = (
    errors.ErrorInvalidRestriction,
    errors.ErrorUnsupportedQueryFilter,
    errors.ErrorUnsupportedPathForQuery,
    errors.ErrorInvalidOperation,
    errors.ErrorInvalidServerVersion,
)
_AUTH_LOCK = Lock()
_LOCKED: set[str] = set()


class DirectProtocol(Protocol):
    @classmethod
    def raw_session(cls, prefix, *args, **kwargs):
        session = super().raw_session(prefix, *args, **kwargs)
        session.trust_env = False
        return session

    def create_session(self):
        session = super().create_session()
        session.verify = getattr(self.config, "outlook_verify", True)
        return session


class DirectConfiguration(Configuration):
    outlook_verify: bool | str = True


class DirectAccount(Account):
    """Use a per-account protocol rather than exchangelib's global configuration cache."""

    @property
    def protocol(self):
        return self._direct_protocol

    @protocol.setter
    def protocol(self, value):
        # Account constructs a standard protocol lazily; bypass its shared cache for actual requests.
        self._direct_protocol = DirectProtocol.__new__(DirectProtocol)
        DirectProtocol.__init__(self._direct_protocol, config=value.config)


def failure(exc):
    if isinstance(exc, ToolError):
        return exc
    if isinstance(exc, errors.UnauthorizedError):
        return ToolError("auth_failed", "Exchange rejected the credentials. Update settings before retrying.")
    if isinstance(exc, errors.ErrorServerBusy):
        return ToolError("throttled", "Exchange is busy. Retry later.")
    if isinstance(exc, (errors.ErrorItemNotFound, errors.ErrorFolderNotFound, errors.ErrorInvalidIdMalformed)):
        return ToolError("not_found", "The item or folder no longer exists. List again to refresh.")
    if isinstance(exc, CONFLICT):
        return ToolError("conflict", "The item or folder changed. Read it again before editing.")
    if isinstance(exc, errors.ErrorAccessDenied):
        return ToolError("refused", "Exchange denied access to this operation.")
    if isinstance(exc, (requests.exceptions.SSLError, ssl.SSLError)):
        return ToolError("tls", "Exchange TLS verification failed. Check the hostname and CA bundle.")
    if isinstance(exc, (ValueError, TypeError)):
        return ToolError("invalid_argument", "Exchange could not process these arguments. Check values and try again.")
    return ToolError("unreachable", "Exchange did not complete the request. Check connectivity and server settings.")


def checked(value: Any) -> Any:
    if isinstance(value, Exception):
        raise value
    return value


def address(value):
    if value is not None and value.email_address:
        return Address(email=value.email_address, name=value.name)
    return None


def addresses(values):
    return [result for value in values or [] if (result := address(value)) is not None]


def clean(value, include_quoted=False):
    cleanup = clean_html if isinstance(value, HTMLBody) else clean_plain
    return cleanup(str(value or ""), include_quoted=include_quoted)


class ExchangeBackend:
    def __init__(self, handles, settings):
        self.store = handles
        self.settings = settings
        self.zone = ZoneInfo(settings.timezone)
        self.scope = f"exchange:{settings.server.casefold()}:{settings.email.casefold()}:{settings.username.casefold()}"
        self.fingerprint = sha256(
            repr((settings.model_dump(), settings.password.get_secret_value())).encode()
        ).hexdigest()
        self._account = None
        self._account_lock = Lock()
        self._authenticated = False
        self._limiter = None

    @property
    def account(self) -> Any:
        if self._account is None:
            with self._account_lock:
                if self._account is None:
                    settings = self.settings
                    host = urlsplit("//" + settings.server.strip())
                    if not host.hostname or host.username or host.path or host.query or host.fragment:
                        raise ValueError("Enter an Exchange hostname, optionally with a port.")
                    bypass = set(
                        filter(None, (os.environ.get("NO_PROXY", "") + "," + os.environ.get("no_proxy", "")).split(","))
                    )
                    bypass.add(host.hostname)
                    os.environ["NO_PROXY"] = os.environ["no_proxy"] = ",".join(sorted(bypass))
                    config = DirectConfiguration(
                        service_endpoint=f"https://{host.netloc}/EWS/Exchange.asmx",
                        credentials=Credentials(settings.username, settings.password.get_secret_value()),
                        auth_type=NTLM if settings.auth == "ntlm" else BASIC,
                        max_connections=4,
                    )
                    config.outlook_verify = (settings.ca_bundle or True) if settings.verify_tls else False
                    self._account = DirectAccount(
                        settings.email,
                        config=config,
                        autodiscover=False,
                        access_type=DELEGATE,
                        default_timezone=self.zone,
                    )
        return self._account

    def guarded(self, operation, arguments):
        def verify():
            with _AUTH_LOCK:
                if self.fingerprint in _LOCKED:
                    raise ToolError("auth_failed", "Update Exchange credentials before retrying.")
                if not self._authenticated:
                    try:
                        self.account.inbox.refresh()
                    except errors.UnauthorizedError:
                        _LOCKED.add(self.fingerprint)
                        raise
                    self._authenticated = True

        verify()
        try:
            return getattr(self, operation)(**arguments)
        except errors.UnauthorizedError:
            with _AUTH_LOCK:
                _LOCKED.add(self.fingerprint)
            raise

    async def execute(self, operation, **arguments):
        if self._limiter is None:
            self._limiter = anyio.CapacityLimiter(4)
        for attempt in range(2):
            try:
                return await anyio.to_thread.run_sync(self.guarded, operation, arguments, limiter=self._limiter)
            except errors.ErrorServerBusy as exc:
                if attempt:
                    raise failure(exc) from None
                await anyio.sleep(max(0, exc.back_off if exc.back_off is not None else 1))
            except Exception as exc:  # noqa: BLE001 - never expose raw EWS request or credential details
                raise failure(exc) from None

    def handle(self, kind, item):
        return self.store.put(self.scope, kind, item.id, getattr(item, "changekey", None))

    def fetch(self, kind, handle, *, fields=None, write=False) -> Any:
        identifier, revision = self.store.get(self.scope, kind, handle)
        items = self.account.fetch([(identifier, None)], only_fields=fields)
        item = checked(next(items, errors.ErrorItemNotFound("Missing item")))
        if not isinstance(item, Message if kind == "m" else CalendarItem):
            raise ToolError("not_found", "The item is not the expected type.")
        if write and revision != item.changekey:
            raise ToolError("conflict", "The item changed. Read it again before editing.")
        return item

    def folders(self):
        return list(self.account.msg_folder_root.walk())

    def folder_path(self, folder):
        parts = []
        root = self.account.msg_folder_root.id
        while folder and folder.id != root:
            parts.append(folder.name)
            folder = folder.parent
        return "/" + "/".join(reversed(parts))

    def folder(self, value):
        if value == "/":
            return self.account.msg_folder_root
        if value.casefold() in ALIASES:
            return getattr(self.account, ALIASES[value.casefold()])
        key = self.store.get(self.scope, "f", value)[0] if value.startswith("f_") else None
        for folder in self.folders():
            if folder.id == key or (
                key is None and self.folder_path(folder).casefold() == "/" + value.strip("/").casefold()
            ):
                return folder
        raise ToolError("not_found", "Folder not found. Use list_folders to discover paths.")

    def folder_info(self, folder, children=()):
        return FolderInfo(
            handle=self.handle("f", folder),
            name=folder.name,
            path=self.folder_path(folder),
            total=folder.total_count or 0,
            unread=folder.unread_count or 0,
            children=[self.folder_info(child, children) for child in children if child.parent.id == folder.id],
        )

    def list_folders(self):
        folders = self.folders()
        items = [
            self.folder_info(folder, folders)
            for folder in folders
            if folder.parent.id == self.account.msg_folder_root.id
        ]
        return Page[FolderInfo](items=items, total=len(items))

    def get_mailbox_info(self):
        folders = self.folders()
        categories = set()
        # The master list is an Outlook roaming configuration, not an item property.
        try:
            entry = self.account.calendar.get_user_configuration("CategoryList", properties="XmlData")
            if entry.xml_data:
                from defusedxml.ElementTree import fromstring

                categories.update(
                    element.attrib["name"]
                    for element in fromstring(entry.xml_data).iter()
                    if element.tag.rsplit("}", 1)[-1] == "category" and "name" in element.attrib
                )
        except (errors.ErrorItemNotFound, errors.ErrorAccessDenied):
            pass
        return MailboxInfo(
            address=self.account.primary_smtp_address,
            display_name=self.account.fullname,
            timezone=self.zone.key,
            folder_counts={
                **{self.folder_path(f): f.total_count or 0 for f in folders},
                "sent": self.account.sent.refresh().total_count or 0,
            },
            master_categories=sorted(categories),
        )

    def summary(self, item):
        conversation = self.handle("c", item.conversation_id) if item.conversation_id else None
        return MessageSummary(
            handle=self.handle("m", item),
            subject=item.subject or "",
            sender=address(item.sender),
            received_at=local(item.datetime_received, self.zone),
            is_read=bool(item.is_read),
            has_attachments=bool(item.has_attachments),
            conversation_handle=conversation,
        )

    def message_folders(self):
        return FolderCollection(
            account=self.account, folders=[f for f in self.folders() if f.folder_class == "IPF.Note"]
        )

    def query_page(self, source, limit, offset, sort="-datetime_received"):
        query = source.only(*SUMMARY).order_by(sort)
        items = [item for item in query[offset : offset + limit + 1] if isinstance(item, Message)]
        return Page[MessageSummary](
            items=[self.summary(item) for item in items[:limit]],
            next_offset=offset + limit if len(items) > limit else None,
        )

    def ews_date(self, value):
        value = local(value, self.zone)
        assert value is not None
        return EWSDateTime.from_datetime(datetime.fromisoformat(value.isoformat()).astimezone(self.zone))

    def list_messages(self, folder, unread, flagged, start, end, sender, category, limit, offset):
        filters = {}
        if start and end:
            window(start, end, self.zone)
        if start:
            filters["datetime_received__gte"] = self.ews_date(start)
        if end:
            filters["datetime_received__lt"] = self.ews_date(end)
        if unread is not None:
            filters["is_read"] = not unread
        if sender:
            filters["sender"] = sender
        if category:
            filters["categories__contains"] = [category]
        query = self.folder(folder).filter(**filters)
        if flagged is not None:
            query = query.filter(follow_up_flag=2) if flagged else query.exclude(follow_up_flag=2)
        return self.query_page(query, limit, offset)

    def search_messages(self, query, folder, limit, offset):
        source = self.folder(folder) if folder else self.message_folders()
        found = {}
        cap = offset + limit + 1
        for term in variants(query):
            try:
                # Quote user keywords so AQS operators in incidental user text are not interpreted.
                aqs = '"' + term.replace('"', " ") + '"'
                hits = list(source.filter(aqs).only(*SUMMARY).order_by("-datetime_received")[:cap])
            except SEARCH_FALLBACK:
                hits = []
            if not hits:
                for clause in (Q(subject__contains=term), Q(body__contains=term), Q(sender__contains=term)):
                    try:
                        hits.extend(source.filter(clause).only(*SUMMARY).order_by("-datetime_received")[:cap])
                    except SEARCH_FALLBACK:
                        continue
            found.update((item.id, item) for item in hits if isinstance(item, Message))
        items = sorted(
            found.values(),
            key=lambda item: (item.datetime_received.isoformat() if item.datetime_received else "", item.id),
            reverse=True,
        )
        return Page[MessageSummary](
            items=[self.summary(item) for item in items[offset : offset + limit]],
            next_offset=offset + limit if len(items) > offset + limit else None,
        )

    def get_thread(self, conversation, limit, offset):
        key, _ = self.store.get(self.scope, "c", conversation)
        from exchangelib.properties import ConversationId

        return self.query_page(
            self.message_folders().filter(conversation_id=ConversationId(id=key)),
            limit,
            offset,
            sort="datetime_received",
        )

    def attachment_info(self, item, attachment):
        key = json.dumps([item.id, attachment.attachment_id.id], separators=(",", ":"))
        return AttachmentInfo(
            handle=self.store.put(self.scope, "a", key),
            name=attachment.name or "attachment",
            content_type=attachment.content_type,
            size=attachment.size,
        )

    def list_attachments(self, message, limit, offset):
        item = self.fetch("m", message, fields=["attachments"])
        return page(AttachmentInfo, [self.attachment_info(item, a) for a in item.attachments], limit, offset)

    def attachment(self, handle):
        key, _ = self.store.get(self.scope, "a", handle)
        item_id, attachment_id = json.loads(key)
        parent = checked(
            next(
                self.account.fetch([(item_id, None)], only_fields=["attachments"]),
                errors.ErrorItemNotFound("Missing attachment parent"),
            )
        )
        for attachment in parent.attachments:
            if attachment.attachment_id.id == attachment_id:
                return attachment
        raise ToolError("not_found", "Attachment no longer exists. List attachments again.")

    def attachment_bytes(self, attachment):
        if not isinstance(attachment, FileAttachment):
            return None
        file: Any = attachment  # exchangelib materializes field descriptors at runtime
        if file.size is not None and file.size > MAX_BYTES:
            return None
        with file.fp as stream:
            content = stream.read(MAX_BYTES + 1)
        return content if len(content) <= MAX_BYTES else None

    def read_attachment(self, attachment, rows_per_sheet):
        item = self.attachment(attachment)
        content = self.attachment_bytes(item)
        if content is None:
            return unsupported("Attachment is not a file or exceeds 10 MB.")
        return extract(item.name or "", content, rows_per_sheet)

    def get_message(self, message, include_quoted, include_headers, max_chars):
        fields = [
            *SUMMARY,
            "body",
            "to_recipients",
            "cc_recipients",
            "datetime_sent",
            "categories",
            "follow_up_flag",
            "importance",
            "attachments",
        ]
        item = self.fetch("m", message, fields=fields + (["headers"] if include_headers else []))
        body = clean(item.body, include_quoted)
        return MessageDetail(
            **self.summary(item).model_dump(),
            body=body[:max_chars],
            truncated=len(body) > max_chars,
            to=addresses(item.to_recipients),
            cc=addresses(item.cc_recipients),
            sent_at=local(item.datetime_sent, self.zone),
            categories=item.categories or [],
            flag={1: "complete", 2: "flag"}.get(item.follow_up_flag, "clear"),
            importance=item.importance or "Normal",
            attachments=[self.attachment_info(item, a) for a in item.attachments],
            headers={h.name: h.value for h in item.headers or []} if include_headers else None,
        )

    def attendees(self, item):
        return [
            address(p.mailbox)
            for p in (item.required_attendees or []) + (item.optional_attendees or []) + (item.resources or [])
        ]

    def event_info(self, item):
        def event_date(value):
            if isinstance(value, date) and not isinstance(value, datetime):
                return datetime.combine(value, time.min, tzinfo=self.zone)
            return local(value, self.zone)

        start, end = event_date(item.start), event_date(item.end)
        if start is None or end is None:
            raise ToolError("not_found", "Exchange returned an event without a time window.")
        return EventInfo(
            handle=self.handle("e", item),
            subject=item.subject or "",
            start=start,
            end=end,
            body=clean(item.body)[:6000],
            location=item.location or "",
            attendees=[person for person in self.attendees(item) if person],
            busy_status=item.legacy_free_busy_status or "Busy",
        )

    def list_events(self, start, end, limit, offset):
        start, end = window(start, end, self.zone)
        query = self.account.calendar.view(start=self.ews_date(start), end=self.ews_date(end)).order_by("start")
        items = list(query[offset : offset + limit + 1])
        return Page[EventInfo](
            items=[self.event_info(item) for item in items[:limit]],
            next_offset=offset + limit if len(items) > limit else None,
        )

    def get_event(self, event):
        return self.event_info(self.fetch("e", event))

    def get_availability(self, start, end, limit, offset):
        from datetime import timedelta

        start, end = window(start, end, self.zone)
        view = checked(
            next(
                iter(
                    self.account.protocol.get_free_busy_info(
                        accounts=[(self.account.primary_smtp_address, "Organizer", False)],
                        start=self.ews_date(start),
                        end=self.ews_date(end),
                        merged_free_busy_interval=30,
                    )
                ),
                None,
            )
        )
        labels = {"0": "Free", "1": "Tentative", "2": "Busy", "3": "OOF", "4": "NoData", "5": "WorkingElsewhere"}
        slots = []
        for index, code in enumerate(view.merged or "" if view is not None else ""):
            left = start + timedelta(minutes=30 * index)
            if left >= end:
                break
            right = min(end, left + timedelta(minutes=30))
            slots.append(BusySlot(start=left, end=right, status=labels.get(code, "NoData")))
        return page(BusySlot, slots, limit, offset)

    def search_contacts(self, query, limit, offset):
        from ..text.persian import normalize

        keyword = normalize(query.strip()).casefold()
        items = []
        for item in self.account.contacts.all().only("display_name", "email_addresses").order_by("display_name"):
            name = item.display_name or ""
            emails = [v.email for v in item.email_addresses or []]
            if any(keyword in normalize(value).casefold() for value in [name, *emails]):
                items.append(ContactInfo(name=name, emails=emails))
            if len(items) > offset + limit:
                break
        return Page[ContactInfo](
            items=items[offset : offset + limit], next_offset=offset + limit if len(items) > offset + limit else None
        )

    def resolve_name(self, query, limit, offset):
        items = {}
        for term in variants(query):
            try:
                for result in self.account.protocol.resolve_names([term], search_scope="ActiveDirectory"):
                    if result.email_address:
                        items[result.email_address] = ContactInfo(name=result.name or "", emails=[result.email_address])
            except errors.ErrorNameResolutionNoResults:
                continue
        return page(ContactInfo, list(items.values()), limit, offset)

    def get_inbox_rules(self, limit, offset):
        items = [InboxRule(name=r.display_name, enabled=r.is_enabled, priority=r.priority) for r in self.account.rules]
        return page(InboxRule, sorted(items, key=lambda rule: rule.priority), limit, offset)

    def get_out_of_office(self):
        settings = self.account.oof_settings
        return OutOfOffice(
            state=settings.state,
            start=local(settings.start, self.zone),
            end=local(settings.end, self.zone),
            internal_reply=clean_html(settings.internal_reply or ""),
            external_reply=clean_html(settings.external_reply or ""),
            external_audience=settings.external_audience,
        )

    def update_item(self, item, fields):
        if fields:
            result = checked(
                self.account.bulk_update(
                    [(item, fields)],
                    conflict_resolution=NEVER_OVERWRITE,
                    message_disposition=SAVE_ONLY,
                    send_meeting_invitations_or_cancellations=SEND_TO_NONE,
                    suppress_read_receipts=True,
                )[0]
            )
            if result:
                item._id = item.ID_ELEMENT_CLS(*result)
        return item

    def write_message(self, handle, fields, change):
        item = self.fetch("m", handle, fields=fields, write=True)
        change(item)
        self.update_item(item, fields)
        return ItemResult(handle=handle, new_handle=self.handle("m", item))

    def batch_write(self, messages, apply):
        def apply_one(handle):
            for attempt in range(2):
                try:
                    return apply(handle)
                except errors.ErrorServerBusy as exc:
                    if attempt:
                        raise failure(exc) from None
                    # Keep completed mutations out of the retry path.
                    from time import sleep

                    sleep(max(0, exc.back_off if exc.back_off is not None else 1))
                except errors.UnauthorizedError:
                    raise
                except Exception as exc:  # noqa: BLE001 - isolate and sanitize per-item failures
                    raise failure(exc) from None

        return batch(messages, apply_one)

    def mark_read(self, messages, read):
        if self.account.version.build < EXCHANGE_2013:
            raise ToolError("refused", "This server cannot suppress outgoing read receipts when marking messages.")
        return self.batch_write(
            messages,
            lambda handle: self.write_message(handle, ["is_read"], lambda item: setattr(item, "is_read", read)),
        )

    def set_flag(self, message, flag):
        return self.write_message(
            message,
            ["follow_up_flag"],
            lambda item: setattr(item, "follow_up_flag", {"flag": 2, "complete": 1, "clear": None}[flag]),
        )

    def set_categories(self, messages, add, remove):
        def change(item):
            item.categories = list(
                dict.fromkeys(
                    category for category in (item.categories or []) + (add or []) if category not in (remove or [])
                )
            )

        return self.batch_write(messages, lambda handle: self.write_message(handle, ["categories"], change))

    def move_messages(self, messages, folder):
        target = self.folder(folder)

        def move(handle):
            item = self.fetch("m", handle, fields=[], write=True)
            item.move(target)
            return ItemResult(handle=handle, new_handle=self.handle("m", item) if item.id else None)

        return self.batch_write(messages, move)

    def delete_messages(self, messages):
        if self.account.version.build < EXCHANGE_2013:
            raise ToolError("refused", "This server cannot suppress outgoing read receipts when deleting messages.")

        def trash(handle):
            item = self.fetch("m", handle, fields=[], write=True)
            item.move_to_trash(send_meeting_cancellations=SEND_TO_NONE, suppress_read_receipts=True)
            return ItemResult(handle=handle)

        return self.batch_write(messages, trash)

    def create_folder(self, name, parent):
        if not name.strip() or "/" in name:
            raise ToolError("invalid_argument", "Use a single non-empty folder name without slashes.")
        folder = Folder(parent=self.folder(parent), name=name.strip(), folder_class="IPF.Note")
        folder.save()
        return self.folder_info(folder)

    def delete_folder(self, folder):
        target = self.folder(folder)
        expected = self.store.get(self.scope, "f", folder)[1] if folder.startswith("f_") else None
        if target.is_distinguished or target.DISTINGUISHED_FOLDER_ID or target.id == self.account.msg_folder_root.id:
            raise ToolError("refused", "Well-known folders cannot be deleted.")
        target.refresh()
        if expected is not None and expected != target.changekey:
            raise ToolError("conflict", "The folder changed. List folders again before deleting it.")
        handle = self.handle("f", target)
        target.delete(delete_type=MOVE_TO_DELETED_ITEMS)
        return ItemResult(handle=handle)

    def draft_result(self, item, body):
        return DraftResult(handle=self.handle("m", item), preview=" ".join(clean_html(str(body)).split())[:200])

    def copy_attachments(self, handles):
        result = []
        for handle in handles or []:
            attachment = self.attachment(handle)
            content = self.attachment_bytes(attachment)
            if content is None:
                raise ToolError("refused", "Cannot copy this attachment type or a file larger than 10 MB.")
            result.append(FileAttachment(name=attachment.name, content_type=attachment.content_type, content=content))
        return result

    def create_draft(self, subject, body, to, cc, bcc, body_format, attachments):
        rendered = HTMLBody(draft_html(body, body_format))
        item = Message(
            account=self.account,
            folder=self.account.drafts,
            subject=subject,
            body=rendered,
            to_recipients=to or [],
            cc_recipients=cc or [],
            bcc_recipients=bcc or [],
            attachments=self.copy_attachments(attachments),
        )
        saved = checked(
            self.account.bulk_create(
                folder=self.account.drafts,
                items=[item],
                message_disposition=SAVE_ONLY,
                send_meeting_invitations=SEND_TO_NONE,
            )[0]
        )
        return self.draft_result(saved, rendered)

    def create_reply_draft(self, message, mode, body, to, cc, bcc, body_format):
        source = self.fetch(
            "m", message, fields=["subject", "sender", "author", "reply_to", "to_recipients", "cc_recipients"]
        )
        rendered = HTMLBody(draft_html(body, body_format))
        if mode == "forward":
            response = source.create_forward(f"Fwd: {source.subject or ''}", rendered, to or [], cc or [], bcc or [])
        else:
            if any(value is not None for value in (to, cc, bcc)):
                raise ToolError("invalid_argument", "Recipient overrides are for forwards only.")
            subject = f"Re: {source.subject or ''}"
            response = (
                source.create_reply_all(subject, rendered)
                if mode == "reply_all"
                else source.create_reply(
                    subject,
                    rendered,
                    to_recipients=source.reply_to
                    or ([source.author or source.sender] if source.author or source.sender else None),
                )
            )
        # BaseReplyItem.save only supports SaveOnly and SendToNone in exchangelib 5.6.
        return self.draft_result(response.save(self.account.drafts), rendered)

    def update_draft(self, draft, subject, body, to, cc, bcc, body_format, attachments):
        item = self.fetch(
            "m",
            draft,
            fields=[
                "is_draft",
                "parent_folder_id",
                "subject",
                "body",
                "attachments",
                "to_recipients",
                "cc_recipients",
                "bcc_recipients",
            ],
            write=True,
        )
        if not item.is_draft or not item.parent_folder_id or item.parent_folder_id.id != self.account.drafts.id:
            raise ToolError("refused", "Only unsent items in Drafts can be edited.")
        copies = self.copy_attachments(attachments)
        values = {
            "subject": subject,
            "body": HTMLBody(draft_html(body, body_format)) if body is not None else None,
            "to_recipients": to,
            "cc_recipients": cc,
            "bcc_recipients": bcc,
        }
        fields = []
        for key, value in values.items():
            if value is not None:
                setattr(item, key, value)
                fields.append(key)
        self.update_item(item, fields)
        if attachments is not None:
            item.detach(list(item.attachments))
            item.attach(copies)
        return self.draft_result(item, item.body)

    def create_event(self, subject, start, end, location, body):
        start, end = window(start, end, self.zone)
        item = CalendarItem(
            account=self.account,
            folder=self.account.calendar,
            subject=subject,
            start=self.ews_date(start),
            end=self.ews_date(end),
            location=location,
            body=body,
            is_response_requested=False,
        )
        item.save(send_meeting_invitations=SEND_TO_NONE)
        return self.event_info(item)

    def personal_event(self, handle):
        item = self.fetch("e", handle, write=True)
        owner = self.account.primary_smtp_address.casefold()
        if any(person is None or person.email.casefold() != owner for person in self.attendees(item)):
            raise ToolError("refused", "Events with other attendees cannot be changed.")
        return item

    def update_event(self, event, subject, start, end, location, body):
        item = self.personal_event(event)
        current = self.event_info(item)
        window(start or current.start, end or current.end, self.zone)
        fields = []
        for key, value in {
            "subject": subject,
            "start": self.ews_date(start) if start else None,
            "end": self.ews_date(end) if end else None,
            "location": location,
            "body": body,
        }.items():
            if value is not None:
                setattr(item, key, value)
                fields.append(key)
        self.update_item(item, fields)
        return self.event_info(item)

    def delete_event(self, event):
        item = self.personal_event(event)
        item.move_to_trash(send_meeting_cancellations=SEND_TO_NONE, suppress_read_receipts=True)
        return ItemResult(handle=event)


def check_connection(settings):
    adapter = ExchangeBackend(None, settings)
    try:
        folders = adapter.guarded("folders", {})
        return ConnectionReport(
            ok=True,
            code="ok",
            detail="Exchange connection succeeded.",
            mailbox_name=adapter.account.fullname or adapter.account.primary_smtp_address,
            folders=len(folders),
        )
    except Exception as exc:  # noqa: BLE001 - return a sanitized connection report
        error = failure(exc)
        code = error.code if error.code in {"tls", "auth_failed", "unreachable", "throttled"} else "unknown"
        return ConnectionReport(ok=False, code=code, detail=error.message)
