from fastmcp import FastMCP
from pydantic import BaseModel

RISK = {
    "list_messages": "read",
    "get_message": "read",
    "list_folders": "read",
    "create_draft": "write",
    "delete_messages": "destructive",
}


class Page(BaseModel):
    items: list[dict]
    total: int
    next_offset: int | None = None
    hint: str | None = None


class Message(BaseModel):
    handle: str
    subject: str
    sender: str = "demo@example.test"
    body: str = "Synthetic example message."


class Change(BaseModel):
    handles: list[str]
    ok: bool = True


def build_fake():
    server = FastMCP("Synthetic Outlook")
    inbox = {"m_demo": Message(handle="m_demo", subject="Demo message")}

    @server.tool()
    def list_messages(folder: str = "inbox", limit: int = 20) -> Page:
        """List synthetic inbox messages."""
        return Page(
            items=[message.model_dump() for message in list(inbox.values())[: max(0, min(limit, 50))]], total=len(inbox)
        )

    @server.tool()
    def get_message(handle: str) -> Message:
        """Read a synthetic message."""
        from fastmcp.exceptions import ToolError

        if handle not in inbox:
            raise ToolError("unknown_handle: List messages again.")
        return inbox[handle]

    @server.tool()
    def list_folders() -> Page:
        """List synthetic mailbox folders."""
        return Page(items=[{"handle": "inbox", "name": "Inbox"}], total=1)

    @server.tool()
    def create_draft(subject: str, body: str) -> Message:
        """Create a synthetic draft without sending anything."""
        return Message(handle="m_draft", subject=subject, body=body)

    @server.tool()
    def delete_messages(handles: list[str]) -> Change:
        """Move synthetic messages out of the inbox."""
        return Change(handles=[handle for handle in handles if inbox.pop(handle, None)])

    return server
