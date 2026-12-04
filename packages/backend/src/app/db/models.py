from datetime import datetime
from uuid import uuid4

from sqlalchemy import JSON, DateTime, Text, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Row:
    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: str(uuid4()))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.current_timestamp())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), onupdate=func.current_timestamp()
    )


class Admin(Row, Base):
    __tablename__ = "admin"
    password_hash: Mapped[str]


class Session(Row, Base):
    __tablename__ = "session"
    token_hash: Mapped[str] = mapped_column(unique=True, index=True)
    expires_at: Mapped[datetime]


class Mailbox(Row, Base):
    __tablename__ = "mailbox"
    server: Mapped[str]
    email: Mapped[str]
    username: Mapped[str]
    auth: Mapped[str]
    timezone: Mapped[str]
    verify_tls: Mapped[bool]
    password_enc: Mapped[str | None]
    status: Mapped[str] = mapped_column(default="unknown")
    status_detail: Mapped[str | None]


class Provider(Row, Base):
    __tablename__ = "provider"
    name: Mapped[str]
    kind: Mapped[str]
    base_url: Mapped[str | None]
    default_model: Mapped[str | None]
    secret_enc: Mapped[str | None]
    status: Mapped[str]
    status_detail: Mapped[str | None]
    account_label: Mapped[str | None]


class OAuthPending(Row, Base):
    __tablename__ = "oauth_pending"
    state: Mapped[str] = mapped_column(unique=True)
    pkce_verifier_enc: Mapped[str]


class Setting(Row, Base):
    __tablename__ = "setting"
    value: Mapped[dict] = mapped_column(JSON)


class Conversation(Row, Base):
    __tablename__ = "conversation"
    title: Mapped[str] = mapped_column(default="New chat")
    provider_id: Mapped[str | None]
    model: Mapped[str | None]
    messages_json: Mapped[str] = mapped_column(Text, default="[]")
