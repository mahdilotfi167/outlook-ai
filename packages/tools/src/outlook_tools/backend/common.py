from datetime import datetime
from zoneinfo import ZoneInfo

from ..errors import ToolError
from .base import BatchResult, ItemResult, Page


def local(value: datetime | None, zone: ZoneInfo) -> datetime | None:
    if value is None:
        return None
    return value.replace(tzinfo=zone) if value.tzinfo is None else value.astimezone(zone)


def window(start: datetime, end: datetime, zone: ZoneInfo) -> tuple[datetime, datetime]:
    lower, upper = local(start, zone), local(end, zone)
    assert lower is not None and upper is not None
    if lower >= upper:
        raise ToolError("invalid_argument", "End must be after start.")
    return lower, upper


def page(model, items, limit=20, offset=0):
    return Page[model](
        items=items[offset : offset + limit],
        total=len(items),
        next_offset=offset + limit if offset + limit < len(items) else None,
    )


def batch(handles, apply):
    results = []
    seen = {}
    for handle in handles:
        if handle in seen:
            results.append(seen[handle])
            continue
        try:
            result = apply(handle)
        except ToolError as exc:
            result = ItemResult(handle=handle, ok=False, code=exc.code, message=exc.message)
        seen[handle] = result
        results.append(result)
    return BatchResult(items=results)
