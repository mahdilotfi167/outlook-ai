from datetime import timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from ..errors import ToolError
from ..text.extract import extract
from ..text.html import clean_html
from ..text.markdown import draft_html
from ..text.persian import normalize
from . import fixtures as demo
from .base import (
    Address,
    AttachmentInfo,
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
from .common import batch, local, page, window


class FakeBackend:
    def __init__(self, handles, settings=None, *, seed=42):
        self.store = handles
        self.owner = settings.email if settings else demo.OWNER
        self.zone = ZoneInfo(settings.timezone if settings else "Asia/Tehran")
        self.scope = f"fake:{seed}:{self.owner}"
        self.folders = demo.FOLDERS.copy()
        self.messages = {m["id"]: m for m in demo.messages(seed)}
        self.events = {
            str(i): {
                "subject": "Weekly planning" if i % 7 == 1 else ("جلسه پروژه" if i % 2 else "Project review"),
                "start": demo.EPOCH + timedelta(days=i),
                "end": demo.EPOCH + timedelta(days=i, hours=1),
                "location": "Demo office",
                "body": "Synthetic calendar",
                "attendees": [Address(email=demo.PEOPLE[0][1])] if i % 3 == 0 else [],
                "rev": 1,
            }
            for i in range(-7, 35)
        }

    async def execute(self, operation, **arguments):
        return getattr(self, operation)(**arguments)

    def handle(self, kind, key, revision=None):
        return self.store.put(self.scope, kind, key, str(revision) if revision is not None else None)

    def lookup(self, kind, handle, records, *, write=False):
        key, rev = self.store.get(self.scope, kind, handle)
        if key not in records:
            raise ToolError("not_found", "The item no longer exists. List again to refresh.")
        record = records[key]
        if write and rev != str(record["rev"]):
            raise ToolError("conflict", "The item changed. Read it again before editing.")
        return key, record

    def folder_key(self, folder):
        if folder.startswith("f_"):
            return self.lookup("f", folder, self.folders)[0]
        for key, path in self.folders.items():
            if folder.casefold() == key or "/" + folder.strip("/").casefold() == path.casefold():
                return key
        raise ToolError("not_found", "Folder not found. Use list_folders to discover paths.")

    def folder_info(self, key):
        path = self.folders[key]
        messages = [m for m in self.messages.values() if m["folder"] == key]
        children = [self.folder_info(child) for child, entry in self.folders.items() if entry.rsplit("/", 1)[0] == path]
        return FolderInfo(
            handle=self.handle("f", key),
            name=path.rsplit("/", 1)[1],
            path=path,
            total=len(messages),
            unread=sum(not m["is_read"] for m in messages),
            children=children,
        )

    def get_mailbox_info(self):
        return MailboxInfo(
            address=self.owner,
            display_name="Demo Mailbox",
            timezone=self.zone.key,
            folder_counts={key: self.folder_info(key).total for key in self.folders},
            master_categories=["Project", "Follow-up"],
        )

    def list_folders(self):
        items = [self.folder_info(key) for key, path in self.folders.items() if path.count("/") == 1]
        return page(FolderInfo, items, len(items))

    def summary(self, item):
        return MessageSummary(
            handle=self.handle("m", item["id"], item["rev"]),
            subject=item["subject"],
            sender=item["sender"],
            received_at=local(item["received_at"], self.zone),
            is_read=item["is_read"],
            has_attachments=bool(item["attachments"]),
            conversation_handle=self.handle("c", item["conversation"]),
        )

    def message_page(self, records, limit, offset, *, oldest=False):
        records = sorted(records, key=lambda message: message["received_at"], reverse=not oldest)
        return Page[MessageSummary](
            items=[self.summary(m) for m in records[offset : offset + limit]],
            total=len(records),
            next_offset=offset + limit if offset + limit < len(records) else None,
        )

    def list_messages(self, folder, unread, flagged, start, end, sender, category, limit, offset):
        key = self.folder_key(folder)
        lower, upper = (
            window(start, end, self.zone) if start and end else (local(start, self.zone), local(end, self.zone))
        )
        records = (
            m
            for m in self.messages.values()
            if m["folder"] == key
            and (unread is None or unread != m["is_read"])
            and (flagged is None or flagged == (m["flag"] == "flag"))
            and (not lower or m["received_at"] >= lower)
            and (not upper or m["received_at"] < upper)
            and (not sender or sender.casefold() == m["sender"]["email"].casefold())
            and (not category or category in m["categories"])
        )
        return self.message_page(records, limit, offset)

    def search_messages(self, query, folder, limit, offset):
        key = self.folder_key(folder) if folder is not None else None
        keyword = normalize(query.strip()).casefold()
        records = (
            m
            for m in self.messages.values()
            if (key is None or m["folder"] == key)
            and any(
                keyword in normalize(value).casefold()
                for value in (m["subject"], clean_html(m["body"]), *m["sender"].values())
            )
        )
        return self.message_page(records, limit, offset)

    def get_thread(self, conversation, limit, offset):
        key, _ = self.store.get(self.scope, "c", conversation)
        return self.message_page(
            (m for m in self.messages.values() if m["conversation"] == key), limit, offset, oldest=True
        )

    def attachment_info(self, name):
        mime, data = demo.ATTACHMENTS[name]
        return AttachmentInfo(handle=self.handle("a", name), name=name, content_type=mime, size=len(data))

    def list_attachments(self, message, limit, offset):
        _, item = self.lookup("m", message, self.messages)
        return page(AttachmentInfo, [self.attachment_info(name) for name in item["attachments"]], limit, offset)

    def read_attachment(self, attachment, rows_per_sheet):
        name, (_, data) = self.lookup("a", attachment, demo.ATTACHMENTS)
        return extract(name, data, rows_per_sheet)

    def get_message(self, message, include_quoted, include_headers, max_chars):
        _, item = self.lookup("m", message, self.messages)
        body = clean_html(item["body"], include_quoted=include_quoted)
        return MessageDetail(
            **self.summary(item).model_dump(),
            body=body[:max_chars],
            truncated=len(body) > max_chars,
            to=[Address(email=email) for email in item["to"]],
            cc=[Address(email=email) for email in item["cc"]],
            sent_at=local(item["received_at"], self.zone),
            categories=item["categories"],
            flag=item["flag"],
            importance="Normal",
            attachments=[self.attachment_info(name) for name in item["attachments"]],
            headers={"Subject": item["subject"]} if include_headers else None,
        )

    def event_info(self, key, event):
        values = {**event, "start": local(event["start"], self.zone), "end": local(event["end"], self.zone)}
        return EventInfo(handle=self.handle("e", key, event["rev"]), **values)

    def event_window(self, start, end):
        start, end = window(start, end, self.zone)
        return sorted(
            ((key, item) for key, item in self.events.items() if item["start"] < end and item["end"] > start),
            key=lambda pair: pair[1]["start"],
        )

    def list_events(self, start, end, limit, offset):
        return page(
            EventInfo, [self.event_info(key, event) for key, event in self.event_window(start, end)], limit, offset
        )

    def get_event(self, event):
        return self.event_info(*self.lookup("e", event, self.events))

    def get_availability(self, start, end, limit, offset):
        start, end = window(start, end, self.zone)
        events = self.event_window(start, end)
        slots = []
        cursor = start
        for _, event in events:
            left, right = max(start, event["start"]), min(end, event["end"])
            if left > cursor:
                slots.append(BusySlot(start=cursor, end=left, status="Free"))
            if right > cursor:
                slots.append(BusySlot(start=max(left, cursor), end=right, status="Busy"))
                cursor = right
        if cursor < end:
            slots.append(BusySlot(start=cursor, end=end, status="Free"))
        return page(BusySlot, slots, limit, offset)

    def search_contacts(self, query, limit, offset):
        keyword = normalize(query.strip()).casefold()
        return page(
            ContactInfo,
            [
                ContactInfo(name=name, emails=[email])
                for name, email in demo.PEOPLE
                if keyword in normalize(f"{name} {email}").casefold()
            ],
            limit,
            offset,
        )

    resolve_name = search_contacts

    def get_inbox_rules(self, limit, offset):
        return page(
            InboxRule,
            [
                InboxRule(name="Project notices", enabled=True, priority=1),
                InboxRule(name="Archive reports", enabled=False, priority=2),
            ],
            limit,
            offset,
        )

    def get_out_of_office(self):
        return OutOfOffice(state="Disabled", external_audience="None")

    def change_message(self, handle, change):
        key, item = self.lookup("m", handle, self.messages, write=True)
        change(item)
        item["rev"] += 1
        self.handle("m", key, item["rev"])
        return ItemResult(handle=handle)

    def mark_read(self, messages, read):
        return batch(messages, lambda handle: self.change_message(handle, lambda item: item.update(is_read=read)))

    def set_flag(self, message, flag):
        return self.change_message(message, lambda item: item.update(flag=flag))

    def set_categories(self, messages, add, remove):
        def change(item):
            item["categories"] = list(
                dict.fromkeys(
                    category for category in item["categories"] + (add or []) if category not in (remove or [])
                )
            )

        return batch(messages, lambda handle: self.change_message(handle, change))

    def move_messages(self, messages, folder):
        target = self.folder_key(folder)
        return batch(messages, lambda handle: self.change_message(handle, lambda item: item.update(folder=target)))

    def delete_messages(self, messages):
        return self.move_messages(messages, "deleted")

    def create_folder(self, name, parent):
        if not name.strip() or "/" in name:
            raise ToolError("invalid_argument", "Use a single non-empty folder name without slashes.")
        path = ("" if parent == "/" else self.folders[self.folder_key(parent)]) + "/" + name.strip()
        if any(value.casefold() == path.casefold() for value in self.folders.values()):
            raise ToolError("conflict", "A folder with this name already exists.")
        key = uuid4().hex
        self.folders[key] = path
        return self.folder_info(key)

    def delete_folder(self, folder):
        key = self.folder_key(folder)
        if key in {"inbox", "drafts", "sent", "deleted", "junk", "archive"}:
            raise ToolError("refused", "Well-known folders cannot be deleted.")
        prefix = self.folders[key]
        target = self.folders["deleted"] + "/" + prefix.rsplit("/", 1)[1]
        if target in self.folders.values() and target != prefix:
            target += " " + key[:8]
        for child, path in self.folders.items():
            if path == prefix or path.startswith(prefix + "/"):
                self.folders[child] = target + path[len(prefix) :]
        return ItemResult(handle=self.handle("f", key))

    def draft_result(self, key, item):
        return DraftResult(
            handle=self.handle("m", key, item["rev"]), preview=" ".join(clean_html(item["body"]).split())[:200]
        )

    def create_draft(self, subject, body, to, cc, bcc, body_format, attachments):
        key = uuid4().hex
        item = {
            "id": key,
            "folder": "drafts",
            "subject": subject,
            "body": draft_html(body, body_format),
            "sender": {"email": self.owner, "name": "Demo Mailbox"},
            "received_at": demo.EPOCH + timedelta(days=1),
            "conversation": key,
            "is_read": True,
            "categories": [],
            "to": to or [],
            "cc": cc or [],
            "bcc": bcc or [],
            "rev": 1,
            "flag": "clear",
            "attachments": [self.lookup("a", a, demo.ATTACHMENTS)[0] for a in attachments or []],
        }
        self.messages[key] = item
        return self.draft_result(key, item)

    def create_reply_draft(self, message, mode, body, to, cc, bcc, body_format):
        _, original = self.lookup("m", message, self.messages)
        if mode != "forward":
            if any(value is not None for value in (to, cc, bcc)):
                raise ToolError("invalid_argument", "Recipient overrides are for forwards only.")
            recipients = [original["sender"]["email"]]
            if mode == "reply_all":
                recipients += original["to"]
                cc = [email for email in original["cc"] if email.casefold() != self.owner.casefold()]
            to = list(dict.fromkeys(email for email in recipients if email.casefold() != self.owner.casefold()))
        result = self.create_draft(
            ("Fwd: " if mode == "forward" else "Re: ") + original["subject"], body, to, cc, bcc, body_format, None
        )
        key, item = self.lookup("m", result.handle, self.messages)
        item["conversation"] = original["conversation"]
        item["body"] += f"<blockquote>{original['body']}</blockquote>"
        return self.draft_result(key, item)

    def update_draft(self, draft, subject, body, to, cc, bcc, body_format, attachments):
        key, item = self.lookup("m", draft, self.messages, write=True)
        if item["folder"] != "drafts":
            raise ToolError("refused", "Only items in Drafts can be edited with update_draft.")
        updates = {
            "subject": subject,
            "body": draft_html(body, body_format) if body is not None else None,
            "to": to,
            "cc": cc,
            "bcc": bcc,
            "attachments": None
            if attachments is None
            else [self.lookup("a", a, demo.ATTACHMENTS)[0] for a in attachments],
        }
        item.update({name: value for name, value in updates.items() if value is not None})
        item["rev"] += 1
        return self.draft_result(key, item)

    def create_event(self, subject, start, end, location, body):
        start, end = window(start, end, self.zone)
        key = uuid4().hex
        self.events[key] = {
            "subject": subject,
            "start": start,
            "end": end,
            "location": location,
            "body": body,
            "attendees": [],
            "rev": 1,
        }
        return self.event_info(key, self.events[key])

    def personal_event(self, handle):
        key, item = self.lookup("e", handle, self.events, write=True)
        if any(person.email.casefold() != self.owner.casefold() for person in item["attendees"]):
            raise ToolError("refused", "Events with other attendees cannot be changed.")
        return key, item

    def update_event(self, event, subject, start, end, location, body):
        key, item = self.personal_event(event)
        start, end = window(start or item["start"], end or item["end"], self.zone)
        updates = {"subject": subject, "start": start, "end": end, "location": location, "body": body}
        item.update({name: value for name, value in updates.items() if value is not None})
        item["rev"] += 1
        return self.event_info(key, item)

    def delete_event(self, event):
        key, _ = self.personal_event(event)
        del self.events[key]
        return ItemResult(handle=event)
