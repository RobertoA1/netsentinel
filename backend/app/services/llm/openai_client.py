"""Cliente OpenAI oficial para gpt-6-luna (texto), TTS (voz) y STT (transcripción)."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from app.core.config import get_settings

log = logging.getLogger("netsentinel.openai")

VALID_TTS_VOICES = ("alloy", "ash", "coral", "echo", "fable", "onyx", "nova", "sage", "shimmer")
VALID_REASONING_EFFORTS = {"none", "low", "medium", "high", "xhigh", "max"}


class OpenAIConfigError(RuntimeError):
    """OPENAI_API_KEY no configurada."""


def is_openai_configured() -> bool:
    return bool(get_settings().openai_api_key.strip())


def build_openai_client(*, base_url: str | None = None, timeout: float = 60.0):
    from openai import OpenAI

    cfg = get_settings()
    api_key = cfg.openai_api_key.strip()
    if not api_key:
        raise OpenAIConfigError("OPENAI_API_KEY no está configurada en el servidor.")
    kwargs: dict[str, Any] = {"api_key": api_key, "timeout": timeout}
    effective_base = (base_url or cfg.openai_base_url or "").strip()
    if effective_base and effective_base.rstrip("/") != "https://api.openai.com/v1":
        kwargs["base_url"] = effective_base
    return OpenAI(**kwargs)


def _extract_response_text(resp: Any) -> str:
    txt = getattr(resp, "output_text", None)
    if isinstance(txt, str) and txt.strip():
        return txt.strip()
    parts: list[str] = []
    for item in getattr(resp, "output", None) or []:
        for block in getattr(item, "content", None) or []:
            t = getattr(block, "text", None)
            if isinstance(t, str) and t:
                parts.append(t)
    return "\n".join(parts).strip()


def generate_text(
    messages: list[dict[str, str]],
    *,
    instructions: str | None = None,
    model: str | None = None,
    reasoning_effort: str | None = None,
    temperature: float | None = None,
    max_output_tokens: int = 900,
    base_url: str | None = None,
    timeout: float = 60.0,
) -> tuple[str, str]:
    """Genera texto con OpenAI Responses API (gpt-6-luna) con respaldo a Chat Completions."""
    cfg = get_settings()
    used_model = (model or cfg.openai_model or "gpt-6-luna").strip()
    effort = (reasoning_effort or cfg.openai_reasoning_effort or "low").strip().lower()
    if effort not in VALID_REASONING_EFFORTS:
        effort = "low"
    client = build_openai_client(base_url=base_url, timeout=timeout)

    # 1) Prefer OpenAI Responses API (native for gpt-6-luna)
    try:
        req: dict[str, Any] = {
            "model": used_model,
            "input": [{"role": m["role"], "content": m["content"]} for m in messages],
            "max_output_tokens": max_output_tokens,
        }
        if instructions:
            req["instructions"] = instructions
        if used_model.startswith(("gpt-5", "gpt-6", "o1", "o3", "o4")):
            req["reasoning"] = {"effort": effort}
        elif temperature is not None:
            req["temperature"] = temperature
        resp = client.responses.create(**req)
        text = _extract_response_text(resp)
        if text:
            return text, getattr(resp, "model", None) or used_model
    except Exception as exc:
        log.info("Responses API fallback to Chat Completions (%s): %s", used_model, type(exc).__name__)

    # 2) Fallback: Chat Completions API (for compatible gateways or non-responses models)
    chat_msgs: list[dict[str, str]] = []
    if instructions:
        chat_msgs.append({"role": "system", "content": instructions})
    chat_msgs.extend({"role": m["role"], "content": m["content"]} for m in messages)
    cc_req: dict[str, Any] = {
        "model": used_model,
        "messages": chat_msgs,
        "max_completion_tokens": max_output_tokens,
    }
    if temperature is not None and not used_model.startswith(("gpt-5", "gpt-6", "o1", "o3", "o4")):
        cc_req["temperature"] = temperature
    cc = client.chat.completions.create(**cc_req)
    content = (cc.choices[0].message.content or "").strip() if cc.choices else ""
    return content, getattr(cc, "model", None) or used_model


def synthesize_speech(
    text: str,
    *,
    language: str = "es",
    voice: str | None = None,
    model: str | None = None,
    timeout: float = 45.0,
) -> tuple[bytes, str, str]:
    """Convierte texto generado por IA a audio MP3 con OpenAI Audio Speech API."""
    cfg = get_settings()
    used_voice = (voice or cfg.openai_tts_voice or "nova").strip().lower()
    if used_voice not in VALID_TTS_VOICES:
        used_voice = "nova"
    primary_model = (model or cfg.openai_tts_model or "gpt-4o-mini-tts").strip()
    clean_text = text.strip()[:4000]
    if not clean_text:
        raise ValueError("El texto para síntesis de voz está vacío.")

    client = build_openai_client(timeout=timeout)
    voice_instructions = (
        "Speak clearly, calmly and concisely in Spanish like a cybersecurity assistant."
        if language == "es"
        else "Speak clearly, calmly and concisely in English like a cybersecurity assistant."
    )

    models_to_try = [primary_model]
    if primary_model != "tts-1":
        models_to_try.append("tts-1")

    last_err: Exception | None = None
    for m in models_to_try:
        try:
            kwargs: dict[str, Any] = {
                "model": m,
                "voice": used_voice,
                "input": clean_text,
                "response_format": "mp3",
            }
            if "gpt-4o" in m or "tts" in m and m not in ("tts-1", "tts-1-hd"):
                kwargs["instructions"] = voice_instructions
            resp = client.audio.speech.create(**kwargs)
            audio = resp.read() if hasattr(resp, "read") else bytes(resp.content)
            return audio, m, used_voice
        except Exception as exc:
            last_err = exc
            log.warning("OpenAI TTS failed with model %s: %s", m, type(exc).__name__)
    assert last_err is not None
    raise last_err


def transcribe_audio(
    audio_bytes: bytes,
    filename: str = "voice.webm",
    *,
    language: str = "es",
    model: str | None = None,
    timeout: float = 45.0,
) -> tuple[str, str]:
    """Transcribe audio de voz a texto con OpenAI Transcriptions API."""
    cfg = get_settings()
    primary_model = (model or cfg.openai_stt_model or "gpt-4o-mini-transcribe").strip()
    client = build_openai_client(timeout=timeout)
    models_to_try = [primary_model]
    if primary_model != "whisper-1":
        models_to_try.append("whisper-1")
    lang_code = "en" if language.lower().startswith("en") else "es"

    last_err: Exception | None = None
    for m in models_to_try:
        try:
            resp = client.audio.transcriptions.create(
                model=m,
                file=(filename or "voice.webm", audio_bytes),
                language=lang_code,
            )
            text = (getattr(resp, "text", None) or "").strip()
            return text, m
        except Exception as exc:
            last_err = exc
            log.warning("OpenAI STT failed with model %s: %s", m, type(exc).__name__)
    assert last_err is not None
    raise last_err


@dataclass
class _AdapterResponse:
    content: str


class OpenAIChatAdapter:
    """Adaptador compatible con `.invoke(messages)` para usar gpt-6-luna en LLMAnalyzer."""

    def __init__(self, *, model: str, base_url: str | None = None, temperature: float = 0.1,
                 timeout_seconds: int = 60):
        self.model = model
        self.base_url = base_url
        self.temperature = temperature
        self.timeout_seconds = timeout_seconds

    def invoke(self, messages: Any) -> _AdapterResponse:
        instructions: str | None = None
        conv: list[dict[str, str]] = []
        if isinstance(messages, str):
            conv.append({"role": "user", "content": messages})
        else:
            for msg in messages:
                role = getattr(msg, "type", None) or (msg.get("role") if isinstance(msg, dict) else "user")
                content = getattr(msg, "content", None) if not isinstance(msg, dict) else msg.get("content", "")
                text = content if isinstance(content, str) else str(content)
                if role in ("system", "developer"):
                    instructions = (instructions + "\n" + text).strip() if instructions else text
                elif role in ("ai", "assistant"):
                    conv.append({"role": "assistant", "content": text})
                else:
                    conv.append({"role": "user", "content": text})
        out, _ = generate_text(
            conv,
            instructions=instructions,
            model=self.model,
            temperature=self.temperature,
            max_output_tokens=700,
            base_url=self.base_url,
            timeout=float(self.timeout_seconds),
        )
        return _AdapterResponse(content=out)
