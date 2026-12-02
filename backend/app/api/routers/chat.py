"""Endpoints del Chatbot IA (OpenAI gpt-6-luna) con voz (TTS/STT) y auditoría."""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import AuditCtx, Principal, audited, require
from app.db.session import get_db
from app.models import ChatMessage
from app.schemas.chat import (
    ChatMessageIn,
    ChatMessageOut,
    ChatSessionCreate,
    ChatSessionOut,
    ChatStatusOut,
    ChatSttOut,
    ChatTtsIn,
    ChatTurnOut,
)
from app.services.chat import service as svc
from app.services.llm.openai_client import (
    VALID_TTS_VOICES,
    OpenAIConfigError,
    is_openai_configured,
    synthesize_speech,
    transcribe_audio,
)

log = logging.getLogger("netsentinel.chat")
router = APIRouter(prefix="/chat", tags=["chat"])
MAX_AUDIO_BYTES = 10 * 1024 * 1024


def _session_out(s, count: int) -> ChatSessionOut:
    return ChatSessionOut(
        id=s.id,
        title=s.title,
        language=s.language,
        model=s.model,
        created_at=s.created_at,
        updated_at=s.updated_at,
        message_count=count,
    )


@router.get("/status", response_model=ChatStatusOut)
def chat_status(_=Depends(require("assistant:view"))):
    cfg = get_settings()
    return ChatStatusOut(
        configured=is_openai_configured(),
        model=cfg.openai_model,
        tts_model=cfg.openai_tts_model,
        stt_model=cfg.openai_stt_model,
        default_voice=cfg.openai_tts_voice,
        voices=list(VALID_TTS_VOICES),
    )


@router.get("/sessions", response_model=list[ChatSessionOut])
def list_sessions(p: Principal = Depends(require("assistant:view")), db: Session = Depends(get_db)):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    return [_session_out(s, cnt) for s, cnt in svc.list_sessions(db, p.user.id)]


@router.post("/sessions", response_model=ChatSessionOut, status_code=201)
def create_session(
    body: ChatSessionCreate,
    p: Principal = Depends(require("assistant:execute")),
    db: Session = Depends(get_db),
    audit: AuditCtx = Depends(audited("create", "assistant", "chat_session")),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    s = svc.create_session(db, p.user.id, language=body.language, title=body.title)
    audit.set(s.id, f"Creó sesión de chatbot #{s.id}", {"language": s.language, "model": s.model})
    return _session_out(s, 0)


@router.get("/sessions/{session_id}/messages", response_model=list[ChatMessageOut])
def session_messages(
    session_id: int,
    p: Principal = Depends(require("assistant:view")),
    db: Session = Depends(get_db),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    s = svc.get_owned_session(db, p.user.id, session_id)
    if s is None:
        raise HTTPException(404, "Sesión de chat no encontrada")
    rows = db.execute(
        select(ChatMessage).where(ChatMessage.session_id == s.id).order_by(ChatMessage.id.asc())
    ).scalars().all()
    return [ChatMessageOut.model_validate(r) for r in rows]


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    p: Principal = Depends(require("assistant:execute")),
    db: Session = Depends(get_db),
    audit: AuditCtx = Depends(audited("delete", "assistant", "chat_session")),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    if not svc.delete_session(db, p.user.id, session_id):
        raise HTTPException(404, "Sesión de chat no encontrada")
    audit.set(session_id, f"Eliminó sesión de chatbot #{session_id}")
    return Response(status_code=204)


@router.post("/message", response_model=ChatTurnOut)
def post_message(
    body: ChatMessageIn,
    p: Principal = Depends(require("assistant:execute")),
    db: Session = Depends(get_db),
    audit: AuditCtx = Depends(audited("execute", "assistant", "chat_message")),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    try:
        session, u_msg, a_msg, count = svc.send_message(
            db,
            p,
            session_id=body.session_id,
            message=body.message,
            language=body.language,
            input_mode=body.input_mode,
            page_context=body.page_context,
        )
    except LookupError as e:
        raise HTTPException(404, str(e))
    except OpenAIConfigError as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        log.warning("Error llamando a OpenAI gpt-6-luna: %s", type(e).__name__)
        raise HTTPException(502, f"No se pudo obtener respuesta de OpenAI ({type(e).__name__}).")

    audit.set(
        session.id,
        f"Consulta al chatbot IA ({body.input_mode}, {body.language}) con {a_msg.model}",
        {
            "session_id": session.id,
            "model": a_msg.model,
            "input_mode": body.input_mode,
            "language": body.language,
            "latency_ms": a_msg.latency_ms,
            "prompt_chars": len(u_msg.content),
            "reply_chars": len(a_msg.content),
        },
    )
    return ChatTurnOut(
        session=_session_out(session, count),
        user_message=ChatMessageOut.model_validate(u_msg),
        assistant_message=ChatMessageOut.model_validate(a_msg),
    )


@router.post("/tts")
def text_to_speech(
    body: ChatTtsIn,
    p: Principal = Depends(require("assistant:execute")),
    audit: AuditCtx = Depends(audited("execute", "assistant", "chat_tts")),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    try:
        audio, used_model, used_voice = synthesize_speech(
            body.text, language=body.language, voice=body.voice
        )
    except OpenAIConfigError as e:
        raise HTTPException(503, str(e))
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:
        log.warning("Error generando TTS con OpenAI: %s", type(e).__name__)
        raise HTTPException(502, f"No se pudo sintetizar audio ({type(e).__name__}).")

    audit.set(
        None,
        f"Síntesis de voz IA ({body.language}, voz {used_voice})",
        {"model": used_model, "voice": used_voice, "language": body.language, "chars": len(body.text)},
    )
    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={"X-TTS-Model": used_model, "X-TTS-Voice": used_voice},
    )


@router.post("/stt", response_model=ChatSttOut)
async def speech_to_text(
    file: UploadFile = File(...),
    language: str = Form("es"),
    p: Principal = Depends(require("assistant:execute")),
    audit: AuditCtx = Depends(audited("execute", "assistant", "chat_stt")),
):
    if p.user is None:
        raise HTTPException(403, "Requiere un usuario autenticado")
    data = await file.read()
    if not data:
        raise HTTPException(422, "Archivo de audio vacío")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "El audio supera el límite de 10 MB")
    lang = "en" if language.lower().startswith("en") else "es"
    try:
        text, used_model = transcribe_audio(data, file.filename or "voice.webm", language=lang)
    except OpenAIConfigError as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        log.warning("Error transcribiendo audio con OpenAI: %s", type(e).__name__)
        raise HTTPException(502, f"No se pudo transcribir el audio ({type(e).__name__}).")

    audit.set(
        None,
        f"Transcripción de voz para chatbot ({lang})",
        {"model": used_model, "language": lang, "audio_bytes": len(data), "text_chars": len(text)},
    )
    return ChatSttOut(text=text, model=used_model, language=lang)
