from alembic import op
from sqlalchemy import JSON, Boolean, Column, DateTime, String, Text, func

revision = "0001"
down_revision = None


def create(name, *columns):
    op.create_table(
        name,
        Column("id", String, primary_key=True),
        Column("created_at", DateTime, nullable=False, server_default=func.current_timestamp()),
        Column("updated_at", DateTime, nullable=False, server_default=func.current_timestamp()),
        *columns,
    )


def upgrade():
    create("admin", Column("password_hash", String, nullable=False))
    create("session", Column("token_hash", String, nullable=False), Column("expires_at", DateTime, nullable=False))
    op.create_index("ix_session_token_hash", "session", ["token_hash"], unique=True)
    create(
        "mailbox",
        *(Column(key, String, nullable=False) for key in ("server", "email", "username", "auth", "timezone", "status")),
        Column("verify_tls", Boolean, nullable=False),
        Column("password_enc", String),
        Column("status_detail", String),
    )
    create(
        "provider",
        *(Column(key, String, nullable=False) for key in ("name", "kind", "status")),
        *(Column(key, String) for key in ("base_url", "default_model", "secret_enc", "status_detail", "account_label")),
    )
    create(
        "oauth_pending",
        Column("state", String, nullable=False, unique=True),
        Column("pkce_verifier_enc", String, nullable=False),
    )
    create("setting", Column("value", JSON, nullable=False))
    create(
        "conversation",
        Column("title", String, nullable=False),
        Column("provider_id", String),
        Column("model", String),
        Column("messages_json", Text, nullable=False),
    )


def downgrade():
    for name in ("conversation", "setting", "oauth_pending", "provider", "mailbox", "session", "admin"):
        op.drop_table(name)
