from alembic import context
from sqlalchemy import create_engine

from app.config import Config
from app.db.models import Base

path = context.config.attributes.get("database_path", Config().data_dir / "app.db")
with create_engine(f"sqlite:///{path}").connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
