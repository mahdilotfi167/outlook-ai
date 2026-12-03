#!/usr/bin/env python3
"""Export a resumable, mock-friendly snapshot of Exchange mail and calendar.

The dump contains:
  manifest.json
  mail/<folder>/messages.jsonl
  mail/<folder>/items/<item>/item.json
  mail/<folder>/items/<item>/attachments/<file>
  calendar/<folder>/events.jsonl
  calendar/<folder>/items/<item>/item.json
  README.md

Safety:
  * Read-only against Exchange.
  * Deleted Items is excluded by default.
  * Attachments over --max-attachment-mb are recorded but not downloaded.
  * The dump contains sensitive mail. It is written with restrictive permissions,
    but you must protect/encrypt the destination directory yourself.

Usage:
  uv run python scripts/export_mailbox_dump.py --dry-run
  uv run python scripts/export_mailbox_dump.py
  uv run python scripts/export_mailbox_dump.py --include-deleted
  uv run python scripts/export_mailbox_dump.py --skip-attachments --limit 5
"""

from __future__ import annotations

import argparse
import getpass
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
from collections.abc import Iterable, Iterator
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

try:
    import requests  # noqa: F401 - dependency of exchangelib; clearer error if missing
except ImportError:  # pragma: no cover
    print("ERROR: missing dependencies. Run: uv sync", file=sys.stderr)
    raise SystemExit(2)

try:
    from exchangelib import (
        BASIC,
        DELEGATE,
        DIGEST,
        GSSAPI,
        IMPERSONATION,
        NTLM,
        SSPI,
        Account,
        Build,
        Configuration,
        Credentials,
        FileAttachment,
        ItemAttachment,
        Version,
    )
    from exchangelib.protocol import BaseProtocol
except ImportError:  # pragma: no cover
    print("ERROR: exchangelib is not installed. Run: uv sync", file=sys.stderr)
    raise SystemExit(2)

TOOL_VERSION = "0.1.0"
DEFAULT_OUTPUT = Path("dump")
DEFAULT_SERVER = "email.bluteam.ir"
MAIL_FOLDER_CLASS = "IPF.Note"
CALENDAR_FOLDER_CLASS = "IPF.Appointment"

MESSAGE_FIELDS = (
    "subject",
    "body",
    "text_body",
    "unique_body",
    "sender",
    "author",
    "to_recipients",
    "cc_recipients",
    "bcc_recipients",
    "reply_to",
    "datetime_sent",
    "datetime_received",
    "last_modified_time",
    "is_read",
    "is_draft",
    "is_from_me",
    "importance",
    "categories",
    "message_id",
    "conversation_id",
    "conversation_topic",
    "size",
    "headers",
    "attachments",
)

CALENDAR_FIELDS = (
    "uid",
    "subject",
    "body",
    "text_body",
    "unique_body",
    "start",
    "end",
    "is_all_day",
    "location",
    "organizer",
    "required_attendees",
    "optional_attendees",
    "resources",
    "categories",
    "reminder_is_set",
    "reminder_minutes_before_start",
    "is_recurring",
    "type",
    "recurrence",
    "recurrence_id",
    "original_start",
    "is_cancelled",
    "is_meeting",
    "meeting_request_was_sent",
    "legacy_free_busy_status",
    "my_response_type",
    "conversation_id",
    "datetime_created",
    "last_modified_time",
    "headers",
    "attachments",
)

AUTH_CONST = {
    "ntlm": NTLM,
    "kerberos": GSSAPI,
    "sspi": SSPI,
    "basic": BASIC,
    "digest": DIGEST,
}


class ExportError(Exception):
    """A configuration or export error."""


def load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    try:
        content = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return
    for raw in content.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
            value = value[1:-1]
        os.environ.setdefault(key, value)


def mask_email(address: str | None) -> str | None:
    if not address:
        return None
    local, _, domain = address.partition("@")
    if not domain:
        return f"{address[:2]}***"
    return f"{local[:2]}***@{domain}"


def normalize_url(server: str, explicit_url: str | None) -> str:
    if explicit_url:
        url = explicit_url.strip()
    else:
        value = server.strip().rstrip("/")
        if value.lower().startswith("http://"):
            raise ExportError("EWS requires HTTPS")
        if "://" in value:
            value = value.split("://", 1)[1]
        value = value.split("/", 1)[0]
        url = f"https://{value}/EWS/Exchange.asmx"
    if not url.lower().startswith("https://"):
        raise ExportError("EWS requires HTTPS")
    return url


def version_from_env(value: str | None) -> Version | None:
    if not value:
        return None
    parts = [int(part) for part in re.findall(r"\d+", value)]
    if len(parts) < 3:
        return None
    while len(parts) < 4:
        parts.append(0)
    try:
        return Version(build=Build(*parts[:4]))
    except Exception:  # noqa: BLE001 - malformed EWS_VERSION is ignored
        return None


def build_account(args: argparse.Namespace, password: str) -> Account:
    username = args.username.strip()
    email = args.email.strip()
    if args.domain and "\\" not in username and "@" not in username:
        username = f"{args.domain}\\{username}"
    access_type = IMPERSONATION if args.impersonate else DELEGATE
    mailbox = args.impersonate or email
    credentials = Credentials(username=username, password=password)
    config = Configuration(
        service_endpoint=args.ews_url,
        credentials=credentials,
        auth_type=AUTH_CONST[args.auth],
        version=version_from_env(os.environ.get("EWS_VERSION")),
        max_connections=4,
    )
    return Account(
        primary_smtp_address=mailbox,
        config=config,
        autodiscover=False,
        access_type=access_type,
    )


def read_password(args: argparse.Namespace) -> str:
    if args.auth in ("kerberos", "sspi"):
        return ""
    password = os.environ.get("EWS_PASSWORD", "")
    if password:
        return password
    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
        if password:
            return password
    if sys.stdin.isatty():
        password = getpass.getpass("EWS password: ")
        if password:
            return password
    raise ExportError("EWS_PASSWORD is not set")


def safe_component(value: str | None, fallback: str = "unnamed") -> str:
    name = unicodedata.normalize("NFC", str(value or fallback))
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", name).strip(" .")
    return name[:120] or fallback


def safe_filename(value: str | None, fallback: str) -> str:
    return safe_component(Path(str(value or fallback)).name, fallback)


def to_iso(value: Any) -> str | None:
    if value is None:
        return None
    try:
        return value.isoformat()
    except Exception:  # noqa: BLE001 - fall back to a string representation
        return str(value)


def mailbox_dict(value: Any) -> dict[str, Any] | None:
    if value is None:
        return None
    if isinstance(value, str):
        return {"name": None, "email": value}
    email = getattr(value, "email_address", None)
    return {
        "name": getattr(value, "name", None),
        "email": email,
        "routing_type": getattr(value, "routing_type", None),
        "mailbox_type": getattr(value, "mailbox_type", None),
    }


def attendee_list(values: Iterable[Any] | None) -> list[dict[str, Any]]:
    result = []
    for value in values or []:
        mailbox = mailbox_dict(getattr(value, "mailbox", None) or value)
        if mailbox is None:
            continue
        mailbox["response_type"] = getattr(value, "response_type", None)
        mailbox["last_response_time"] = to_iso(getattr(value, "last_response_time", None))
        result.append(mailbox)
    return result


def header_list(values: Iterable[Any] | None) -> list[dict[str, str | None]]:
    return [
        {"name": getattr(header, "name", None), "value": getattr(header, "value", None)}
        for header in (values or [])
    ]


def body_parts(item: Any) -> dict[str, Any]:
    body = getattr(item, "body", None)
    text_body = getattr(item, "text_body", None)
    body_type = str(getattr(body, "body_type", "Text") or "Text")
    raw = str(body) if body is not None else None
    if body_type.lower() == "html":
        text = text_body or None
        html = raw
    else:
        text = text_body or raw
        html = None
    unique = getattr(item, "unique_body", None)
    unique_type = str(getattr(unique, "body_type", "Text") or "Text")
    unique_raw = str(unique) if unique is not None else None
    return {
        "type": body_type,
        "text": text,
        "html": html,
        "raw": raw if body_type.lower() not in ("text", "html") else None,
        "unique": {
            "type": unique_type,
            "text": unique_raw if unique_type.lower() == "text" else None,
            "html": unique_raw if unique_type.lower() == "html" else None,
        }
        if unique_raw is not None
        else None,
    }


def write_secure(path: Path, data: bytes | str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(path.parent, 0o700)
    except OSError:
        pass
    tmp = path.with_name(path.name + ".tmp")
    if isinstance(data, str):
        tmp.write_text(data, encoding="utf-8")
    else:
        tmp.write_bytes(data)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    tmp.replace(path)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def write_json(path: Path, data: Any) -> None:
    write_secure(path, json.dumps(data, ensure_ascii=False, indent=2, default=str) + "\n")


def unique_attachment_path(directory: Path, filename: str) -> Path:
    candidate = directory / filename
    if not candidate.exists():
        return candidate
    stem, suffix = candidate.stem, candidate.suffix
    for index in range(2, 10000):
        candidate = directory / f"{stem}-{index}{suffix}"
        if not candidate.exists():
            return candidate
    return directory / f"{stem}-{int(time.time())}{suffix}"


def export_attachments(
    item: Any,
    item_dir: Path,
    output_root: Path,
    args: argparse.Namespace,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    metadata: list[dict[str, Any]] = []
    stats = {"exported": 0, "skipped": 0, "bytes": 0}
    cap = int(args.max_attachment_mb * 1024 * 1024)
    attachment_dir = item_dir / "attachments"

    for index, attachment in enumerate(getattr(item, "attachments", None) or [], start=1):
        name = getattr(attachment, "name", None)
        entry: dict[str, Any] = {
            "index": index,
            "kind": type(attachment).__name__,
            "name": name,
            "content_type": getattr(attachment, "content_type", None),
            "size": getattr(attachment, "size", None),
            "is_inline": bool(getattr(attachment, "is_inline", False)),
            "content_id": getattr(attachment, "content_id", None),
            "exported": False,
        }
        if isinstance(attachment, ItemAttachment):
            entry["reason"] = "embedded item metadata only"
            entry["item_type"] = type(getattr(attachment, "item", None)).__name__
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        if not isinstance(attachment, FileAttachment):
            entry["reason"] = f"unsupported attachment type {type(attachment).__name__}"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        if args.skip_attachments:
            entry["reason"] = "attachments disabled"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        if args.skip_inline and entry["is_inline"]:
            entry["reason"] = "inline attachment skipped"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        declared_size = entry["size"]
        if isinstance(declared_size, int) and cap and declared_size > cap:
            entry["reason"] = f"larger than {args.max_attachment_mb} MiB"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        try:
            content = attachment.content
        except Exception as exc:  # noqa: BLE001 - one bad attachment must not abort the dump
            entry["reason"] = f"download failed: {type(exc).__name__}: {exc}"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        if content is None:
            entry["reason"] = "empty attachment content"
            stats["skipped"] += 1
            metadata.append(entry)
            continue
        if cap and len(content) > cap:
            entry["reason"] = f"larger than {args.max_attachment_mb} MiB"
            stats["skipped"] += 1
            metadata.append(entry)
            continue

        filename = safe_filename(name, f"attachment-{index}.bin")
        path = unique_attachment_path(attachment_dir, filename)
        write_secure(path, content)
        entry.update(
            exported=True,
            path=path.relative_to(output_root).as_posix(),
            sha256=hashlib.sha256(content).hexdigest(),
            size=len(content),
        )
        stats["exported"] += 1
        stats["bytes"] += len(content)
        metadata.append(entry)
    return metadata, stats


def item_stem(item: Any, index: int) -> str:
    stamp = (
        getattr(item, "datetime_received", None)
        or getattr(item, "datetime_sent", None)
        or getattr(item, "start", None)
    )
    if isinstance(stamp, datetime):
        prefix = stamp.strftime("%Y%m%d-%H%M%S")
    elif isinstance(stamp, date):
        prefix = stamp.strftime("%Y%m%d")
    else:
        prefix = "unknown"
    key_source = (
        getattr(item, "id", None)
        or getattr(item, "message_id", None)
        or getattr(item, "uid", None)
        or f"{index}-{stamp}"
    )
    key = hashlib.sha256(str(key_source).encode("utf-8")).hexdigest()[:12]
    return f"{prefix}_{key}"


def serialize_message(item: Any, folder_path: str, attachments: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "schema": "outlook-ai.message/1",
        "folder": folder_path,
        "id": getattr(item, "id", None),
        "message_id": getattr(item, "message_id", None),
        "conversation_id": getattr(item, "conversation_id", None),
        "conversation_topic": getattr(item, "conversation_topic", None),
        "subject": getattr(item, "subject", None),
        "sender": mailbox_dict(getattr(item, "sender", None)),
        "author": mailbox_dict(getattr(item, "author", None)),
        "to": attendee_list(getattr(item, "to_recipients", None)),
        "cc": attendee_list(getattr(item, "cc_recipients", None)),
        "bcc": attendee_list(getattr(item, "bcc_recipients", None)),
        "reply_to": attendee_list(getattr(item, "reply_to", None)),
        "datetime_sent": to_iso(getattr(item, "datetime_sent", None)),
        "datetime_received": to_iso(getattr(item, "datetime_received", None)),
        "last_modified_time": to_iso(getattr(item, "last_modified_time", None)),
        "is_read": getattr(item, "is_read", None),
        "is_draft": getattr(item, "is_draft", None),
        "is_from_me": getattr(item, "is_from_me", None),
        "importance": str(getattr(item, "importance", "") or "") or None,
        "categories": list(getattr(item, "categories", None) or []),
        "size": getattr(item, "size", None),
        "headers": header_list(getattr(item, "headers", None)),
        "body": body_parts(item),
        "attachments": attachments,
    }


def serialize_calendar_item(
    item: Any, folder_path: str, attachments: list[dict[str, Any]]
) -> dict[str, Any]:
    recurrence = getattr(item, "recurrence", None)
    return {
        "schema": "outlook-ai.calendar-event/1",
        "folder": folder_path,
        "id": getattr(item, "id", None),
        "uid": getattr(item, "uid", None),
        "subject": getattr(item, "subject", None),
        "start": to_iso(getattr(item, "start", None)),
        "end": to_iso(getattr(item, "end", None)),
        "is_all_day": getattr(item, "is_all_day", None),
        "location": getattr(item, "location", None),
        "organizer": mailbox_dict(getattr(item, "organizer", None)),
        "required_attendees": attendee_list(getattr(item, "required_attendees", None)),
        "optional_attendees": attendee_list(getattr(item, "optional_attendees", None)),
        "resources": attendee_list(getattr(item, "resources", None)),
        "categories": list(getattr(item, "categories", None) or []),
        "reminder": {
            "is_set": getattr(item, "reminder_is_set", None),
            "minutes_before_start": getattr(item, "reminder_minutes_before_start", None),
        },
        "is_recurring": getattr(item, "is_recurring", None),
        "type": str(getattr(item, "type", "") or "") or None,
        "recurrence": str(recurrence) if recurrence is not None else None,
        "recurrence_id": to_iso(getattr(item, "recurrence_id", None)),
        "original_start": to_iso(getattr(item, "original_start", None)),
        "is_cancelled": getattr(item, "is_cancelled", None),
        "is_meeting": getattr(item, "is_meeting", None),
        "meeting_request_was_sent": getattr(item, "meeting_request_was_sent", None),
        "legacy_free_busy_status": getattr(item, "legacy_free_busy_status", None),
        "my_response_type": getattr(item, "my_response_type", None),
        "conversation_id": getattr(item, "conversation_id", None),
        "datetime_created": to_iso(getattr(item, "datetime_created", None)),
        "last_modified_time": to_iso(getattr(item, "last_modified_time", None)),
        "headers": header_list(getattr(item, "headers", None)),
        "body": body_parts(item),
        "attachments": attachments,
    }


def rebuild_jsonl(folder_dir: Path, name: str) -> int:
    item_files = sorted(folder_dir.glob("items/*/item.json"))
    lines = []
    for item_file in item_files:
        try:
            data = json.loads(item_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        lines.append(json.dumps(data, ensure_ascii=False, default=str))
    write_secure(folder_dir / name, "\n".join(lines) + ("\n" if lines else ""))
    return len(lines)


def folder_stats(folder_dir: Path, total: int) -> dict[str, Any]:
    item_files = list(folder_dir.glob("items/*/item.json"))
    attachments = 0
    attachment_bytes = 0
    attachment_skipped = 0
    for item_file in item_files:
        try:
            data = json.loads(item_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        for attachment in data.get("attachments", []):
            if attachment.get("exported"):
                attachments += 1
                attachment_bytes += int(attachment.get("size") or 0)
            else:
                attachment_skipped += 1
    size = sum(path.stat().st_size for path in folder_dir.rglob("*") if path.is_file())
    return {
        "total": total,
        "exported": len(item_files),
        "remaining": max(total - len(item_files), 0),
        "attachments": attachments,
        "attachments_skipped": attachment_skipped,
        "attachment_bytes": attachment_bytes,
        "bytes": size,
    }


def walk_mail_folder(folder: Any, path: str) -> Iterator[tuple[Any, str]]:
    yield folder, path
    try:
        children = list(folder.children)
    except Exception:  # noqa: BLE001 - a broken subfolder should not stop the export
        children = []
    for child in children:
        if not str(getattr(child, "folder_class", "") or "").startswith(MAIL_FOLDER_CLASS):
            continue
        yield from walk_mail_folder(child, f"{path}/{safe_component(child.name)}")


def discover_mail_folders(account: Account, include_deleted: bool) -> list[tuple[Any, str]]:
    result = []
    for top in account.msg_folder_root.children:
        if not str(getattr(top, "folder_class", "") or "").startswith(MAIL_FOLDER_CLASS):
            continue
        if str(top.name).lower() == "deleted items" and not include_deleted:
            continue
        result.extend(walk_mail_folder(top, safe_component(top.name)))
    return result


def walk_calendar_folder(folder: Any, path: str) -> Iterator[tuple[Any, str]]:
    yield folder, path
    try:
        children = list(folder.children)
    except Exception:  # noqa: BLE001 - a broken subfolder should not stop the export
        children = []
    for child in children:
        if not str(getattr(child, "folder_class", "") or "").startswith(CALENDAR_FOLDER_CLASS):
            continue
        yield from walk_calendar_folder(child, f"{path}/{safe_component(child.name)}")


def iter_items(folder: Any, fields: Iterable[str], limit: int) -> Iterator[Any]:
    try:
        queryset = folder.all().only(*fields)
    except Exception:  # noqa: BLE001 - fall back to full item shape
        queryset = folder.all()
    for index, item in enumerate(queryset, start=1):
        if limit and index > limit:
            break
        yield item


def export_folder(
    folder: Any,
    folder_path: str,
    kind: str,
    fields: Iterable[str],
    args: argparse.Namespace,
    output_root: Path,
) -> tuple[dict[str, Any], list[str]]:
    base = output_root / ("mail" if kind == "mail" else "calendar")
    folder_dir = base / folder_path
    total = int(getattr(folder, "total_count", 0) or 0)
    errors: list[str] = []
    exported = 0
    skipped_existing = 0

    if not args.dry_run:
        print(f"[{kind}] {folder_path}: {total} items")
    index = 0
    for item in iter_items(folder, fields, args.limit):
        index += 1
        stem = item_stem(item, index)
        item_dir = folder_dir / "items" / stem
        item_file = item_dir / "item.json"
        if item_file.exists():
            skipped_existing += 1
            continue
        try:
            attachments, _ = export_attachments(item, item_dir, output_root, args)
            if kind == "mail":
                data = serialize_message(item, folder_path, attachments)
            else:
                data = serialize_calendar_item(item, folder_path, attachments)
            write_json(item_file, data)
            exported += 1
        except Exception as exc:  # noqa: BLE001 - one bad item must not abort the export
            message = f"{folder_path} item {index}: {type(exc).__name__}: {exc}"
            errors.append(message)
            print(f"  WARN {message}", file=sys.stderr)
            continue
        if not args.dry_run and exported % 50 == 0:
            print(f"  {exported} exported…", flush=True)

    if args.dry_run:
        return (
            {
                "kind": kind,
                "path": folder_path,
                "total": total,
                "exported": 0,
                "attachments": 0,
                "attachments_skipped": 0,
                "attachment_bytes": 0,
                "bytes": 0,
                "errors": errors,
            },
            errors,
        )

    jsonl_count = rebuild_jsonl(folder_dir, "messages.jsonl" if kind == "mail" else "events.jsonl")
    stats = folder_stats(folder_dir, total)
    stats.update(
        kind=kind,
        path=folder_path,
        skipped_existing=skipped_existing,
        jsonl_items=jsonl_count,
        errors=errors,
    )
    print(
        f"  done: {stats['exported']} in dump ({skipped_existing} already present), "
        f"{stats['remaining']} remaining, {stats['attachments']} attachments"
    )
    return stats, errors


def write_dump_readme(output_root: Path) -> None:
    readme = """# Mailbox dump

This directory contains a sensitive snapshot of a mailbox and calendar.
Do not commit it to git. Store it on an encrypted volume and delete it when
it is no longer needed.

## Layout

```text
manifest.json
mail/<Folder>/messages.jsonl
mail/<Folder>/items/<item>/item.json
mail/<Folder>/items/<item>/attachments/<file>
calendar/<Folder>/events.jsonl
calendar/<Folder>/items/<item>/item.json
```

`messages.jsonl` and `events.jsonl` are rebuilt from `items/*/item.json`, so
the dump is resumable: rerunning the exporter skips items that already have an
`item.json`.

## Message schema

Each mail JSON object uses `schema: outlook-ai.message/1` and contains:

- `id`, `message_id`, `conversation_id`, `conversation_topic`
- `folder`, `subject`, sender/author, to/cc/bcc/reply_to
- sent/received timestamps, read/draft flags, importance, categories
- `headers`
- `body`: `type`, `text`, `html`, optional `unique`
- `attachments`: metadata and relative `path` for exported files

`body.html` is the original HTML. `body.text` is Exchange's text body when
available. Attachments that were skipped have an `exported: false` and a
`reason`.

## Calendar schema

Each event uses `schema: outlook-ai.calendar-event/1` and contains subject,
start/end, all-day flag, location, organizer, attendees, resources, categories,
reminder settings, recurrence text, item type, cancellation/meeting flags,
free/busy status, response type, body and attachments.

Recurring events are exported as their master items, not expanded into every
occurrence. Use the `recurrence` text for human inspection; for expansion,
use the EWS `CalendarView` while the server is available.

## Loading it in a mock

```python
import json
from pathlib import Path

root = Path("dump")
messages = [
    json.loads(line)
    for line in (root / "mail/Inbox/messages.jsonl").read_text(encoding="utf-8").splitlines()
    if line
]
events = [
    json.loads(line)
    for line in (root / "calendar/Calendar/events.jsonl").read_text(encoding="utf-8").splitlines()
    if line
]
```

Attachments are stored relative to the dump root, so a mock can serve
`root / attachment["path"]`.
"""
    write_secure(output_root / "README.md", readme)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Export a resumable mail/calendar dump from Exchange EWS.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  %(prog)s --dry-run\n"
            "  %(prog)s\n"
            "  %(prog)s --include-deleted\n"
            "  %(prog)s --skip-attachments --limit 5\n"
        ),
    )
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="dump directory (default: dump)")
    parser.add_argument("--server", default=os.environ.get("EWS_SERVER", DEFAULT_SERVER))
    parser.add_argument("--ews-url", default=os.environ.get("EWS_URL"))
    parser.add_argument("--email", default=os.environ.get("EWS_EMAIL", ""))
    parser.add_argument("--username", default=os.environ.get("EWS_USERNAME", ""))
    parser.add_argument("--domain", default=os.environ.get("EWS_DOMAIN"))
    parser.add_argument("--auth", choices=tuple(AUTH_CONST), default=os.environ.get("EWS_AUTH", "ntlm"))
    parser.add_argument("--impersonate", default=os.environ.get("EWS_IMPERSONATE"))
    parser.add_argument("--password-stdin", action="store_true")
    parser.add_argument("--include-deleted", action="store_true", help="include Deleted Items")
    parser.add_argument("--skip-attachments", action="store_true", help="metadata only")
    parser.add_argument("--skip-inline", action="store_true", help="skip inline images")
    parser.add_argument("--max-attachment-mb", type=float, default=25.0)
    parser.add_argument("--limit", type=int, default=0, help="max items per folder; 0 = all")
    parser.add_argument("--skip-mail", action="store_true")
    parser.add_argument("--skip-calendar", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="list selected folders and counts only")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--version", action="version", version=f"%(prog)s {TOOL_VERSION}")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    load_env_file(Path(".env"))
    args = parse_args(argv)
    started_at = datetime.now(UTC)
    start = time.perf_counter()

    if args.limit < 0:
        print("ERROR: --limit must be >= 0", file=sys.stderr)
        return 2
    if args.max_attachment_mb < 0:
        print("ERROR: --max-attachment-mb must be >= 0", file=sys.stderr)
        return 2
    if args.auth in ("kerberos", "sspi"):
        # No password needed; the ticket/current Windows identity is used.
        pass
    elif not args.username or not args.email:
        print("ERROR: EWS_USERNAME and EWS_EMAIL are required", file=sys.stderr)
        return 2

    try:
        args.ews_url = normalize_url(args.server, args.ews_url)
        password = read_password(args)
    except ExportError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    output_root = args.output.resolve()
    print(f"Mailbox dump {TOOL_VERSION}")
    print(f"Target: {args.ews_url}")
    print(f"Mailbox: {mask_email(args.impersonate or args.email)}")
    print(f"Output: {output_root}")
    print(f"Mode: {'dry-run' if args.dry_run else 'export'}")
    print(flush=True)

    BaseProtocol.TIMEOUT = 120
    try:
        account = build_account(args, password)
        _ = account.inbox.total_count  # force authentication
    except Exception as exc:  # noqa: BLE001 - report the login failure cleanly
        print(f"ERROR: cannot open mailbox: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

    mail_folders = [] if args.skip_mail else discover_mail_folders(account, args.include_deleted)
    calendar_folders = [] if args.skip_calendar else list(walk_calendar_folder(account.calendar, "Calendar"))

    if args.dry_run:
        print("Mail folders:")
        for folder, path in mail_folders:
            print(f"  {path}: {folder.total_count} items")
        if not args.skip_calendar:
            print("Calendar folders:")
            for folder, path in calendar_folders:
                print(f"  {path}: {folder.total_count} items")
        print("Dry run: no data written.")
        return 0

    output_root.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(output_root, 0o700)
    except OSError:
        pass
    write_dump_readme(output_root)

    all_stats: list[dict[str, Any]] = []
    all_errors: list[str] = []
    for folder, path in mail_folders:
        stats, errors = export_folder(folder, path, "mail", MESSAGE_FIELDS, args, output_root)
        all_stats.append(stats)
        all_errors.extend(errors)
    for folder, path in calendar_folders:
        stats, errors = export_folder(folder, path, "calendar", CALENDAR_FIELDS, args, output_root)
        all_stats.append(stats)
        all_errors.extend(errors)

    mail_stats = [stat for stat in all_stats if stat["kind"] == "mail"]
    calendar_stats = [stat for stat in all_stats if stat["kind"] == "calendar"]
    manifest = {
        "schema": "outlook-ai.mailbox-dump/1",
        "tool": "export_mailbox_dump",
        "version": TOOL_VERSION,
        "created_at": started_at.isoformat(timespec="seconds"),
        "completed_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "duration_seconds": round(time.perf_counter() - start, 1),
        "source": {
            "ews_url": args.ews_url,
            "exchange_build": str(account.version.build),
            "mailbox": mask_email(args.impersonate or args.email),
            "auth": args.auth,
        },
        "options": {
            "include_deleted": args.include_deleted,
            "skip_attachments": args.skip_attachments,
            "skip_inline": args.skip_inline,
            "max_attachment_mb": args.max_attachment_mb,
            "limit_per_folder": args.limit,
        },
        "counts": {
            "mail_items": sum(stat["exported"] for stat in mail_stats),
            "calendar_items": sum(stat["exported"] for stat in calendar_stats),
            "attachments": sum(stat["attachments"] for stat in all_stats),
            "attachments_skipped": sum(stat["attachments_skipped"] for stat in all_stats),
            "attachment_bytes": sum(stat["attachment_bytes"] for stat in all_stats),
            "dump_bytes": sum(stat["bytes"] for stat in all_stats),
        },
        "mail_folders": mail_stats,
        "calendar_folders": calendar_stats,
        "errors": all_errors,
    }
    write_json(output_root / "manifest.json", manifest)
    print()
    print(
        f"Exported {manifest['counts']['mail_items']} mail items, "
        f"{manifest['counts']['calendar_items']} calendar items, "
        f"{manifest['counts']['attachments']} attachments "
        f"({manifest['counts']['dump_bytes'] / 1024 / 1024:.1f} MiB)."
    )
    if all_errors:
        print(f"Completed with {len(all_errors)} item error(s); see manifest.json.", file=sys.stderr)
        return 1
    print(f"Manifest: {output_root / 'manifest.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
