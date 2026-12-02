from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import ORM


class ChatStatusOut(BaseModel):
    configured: bool
    model: str
    tts_model: str
    stt_model: str
    default_voice: str
    voices: list[str]


class ChatSessionCreate(BaseModel):
    title: str | None = Field(None, max_length=200)
    language: Literal["es", "en"] = "es"


class ChatSessionOut(ORM):
    id: int
    title: str
    language: str
    model: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class ChatMessageOut(ORM):
    id: int
    session_id: int
    role: str
    content: str
    input_mode: str
    language: str
    model: str | None
    latency_ms: int | None
    created_at: datetime


class ChatMessageIn(BaseModel):
    session_id: int | None = None
    message: str = Field(min_length=1, max_length=4000)
    language: Literal["es", "en"] = "es"
    input_mode: Literal["text", "voice"] = "text"
    page_context: str | None = Field(None, max_length=200)


class ChatTurnOut(BaseModel):
    session: ChatSessionOut
    user_message: ChatMessageOut
    assistant_message: ChatMessageOut


class ChatTtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    language: Literal["es", "en"] = "es"
    voice: str | None = Field(None, max_length=32)


class ChatSttOut(BaseModel):
    text: str
    model: str
    language: str
