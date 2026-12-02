"""Chatbot IA (OpenAI gpt-6-luna): sesiones y mensajes persistidos en PostgreSQL.

Revision ID: 0003
Revises: 0002
"""
from alembic import op

import app.models  # noqa: F401
from app.db.base import Base

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

CHAT_TABLES = ["chat_sessions", "chat_messages"]


def upgrade() -> None:
    bind = op.get_bind()
    tables = [Base.metadata.tables[t] for t in CHAT_TABLES]
    Base.metadata.create_all(bind=bind, tables=tables, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    tables = [Base.metadata.tables[t] for t in reversed(CHAT_TABLES)]
    Base.metadata.drop_all(bind=bind, tables=tables, checkfirst=True)
