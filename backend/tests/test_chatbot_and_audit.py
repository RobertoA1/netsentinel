"""Pruebas para Chatbot IA (gpt-6-luna), voz (TTS/STT), proveedor OpenAI y exportación de auditoría."""
from __future__ import annotations

import app.api.routers.chat as chat_router
import app.services.chat.service as chat_svc
import app.services.llm.openai_client as oai
from app.schemas.settings import LLMSettings
from app.services.llm.chain import LLMAnalyzer, build_chat_model
from helpers import API


def test_chat_status_and_sessions_and_audit(app_client, admin_headers, make_user, monkeypatch):
    # Estado reporta gpt-6-luna
    st = app_client.get(f"{API}/chat/status", headers=admin_headers)
    assert st.status_code == 200
    body = st.json()
    assert body["model"] == "gpt-6-luna"
    assert "nova" in body["voices"]

    # Sin OPENAI_API_KEY, /chat/message responde 503 claro
    monkeypatch.setattr(chat_svc, "generate_text", lambda *a, **kw: (_ for _ in ()).throw(oai.OpenAIConfigError("falta key")))
    r503 = app_client.post(f"{API}/chat/message", headers=admin_headers, json={"message": "Hola", "language": "es"})
    assert r503.status_code == 503

    # Con respuesta simulada de gpt-6-luna: persiste sesión, mensajes y registra auditoría
    captured = {}

    def fake_generate(messages, *, instructions=None, model=None, **kw):
        captured["messages"] = messages
        captured["instructions"] = instructions
        captured["model"] = model
        return "Resumen de prueba desde gpt-6-luna.", "gpt-6-luna"

    monkeypatch.setattr(chat_svc, "generate_text", fake_generate)
    res = app_client.post(
        f"{API}/chat/message",
        headers=admin_headers,
        json={"message": "¿Cuál es el estado de la red?", "language": "es", "input_mode": "voice", "page_context": "/dashboard"},
    )
    assert res.status_code == 200
    turn = res.json()
    assert turn["assistant_message"]["model"] == "gpt-6-luna"
    assert turn["assistant_message"]["content"] == "Resumen de prueba desde gpt-6-luna."
    assert turn["user_message"]["input_mode"] == "voice"
    assert captured["model"] == "gpt-6-luna"
    assert "TELEMETRY" in captured["instructions"]

    sid = turn["session"]["id"]
    msgs = app_client.get(f"{API}/chat/sessions/{sid}/messages", headers=admin_headers)
    assert msgs.status_code == 200 and len(msgs.json()) == 2

    # Otro usuario no puede ver ni borrar la sesión ajena
    other = make_user("otro_chat", "analyst")
    assert app_client.get(f"{API}/chat/sessions/{sid}/messages", headers=other).status_code == 404
    assert app_client.delete(f"{API}/chat/sessions/{sid}", headers=other).status_code == 404

    # Auditoría registró la consulta al chatbot
    evs = app_client.get(f"{API}/audit/events?module=assistant&event_type=execute", headers=admin_headers).json()
    assert evs["total"] >= 1
    assert any(e["details"].get("model") == "gpt-6-luna" for e in evs["items"])

    # Eliminar sesión propia
    assert app_client.delete(f"{API}/chat/sessions/{sid}", headers=admin_headers).status_code == 204


def test_chat_tts_and_stt_and_audit(app_client, admin_headers, monkeypatch):
    monkeypatch.setattr(chat_router, "synthesize_speech", lambda text, **kw: (b"ID3-fake-mp3", "gpt-4o-mini-tts", "nova"))
    r = app_client.post(f"{API}/chat/tts", headers=admin_headers, json={"text": "Hola mundo", "language": "es", "voice": "nova"})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("audio/mpeg")
    assert r.content == b"ID3-fake-mp3"

    monkeypatch.setattr(chat_router, "transcribe_audio", lambda data, fn, **kw: ("muéstrame las alertas críticas", "gpt-4o-mini-transcribe"))
    r2 = app_client.post(
        f"{API}/chat/stt",
        headers=admin_headers,
        files={"file": ("voice.webm", b"fake-audio-bytes", "audio/webm")},
        data={"language": "es"},
    )
    assert r2.status_code == 200
    assert r2.json()["text"] == "muéstrame las alertas críticas"


def test_openai_provider_in_llm_analyzer(monkeypatch):
    monkeypatch.setattr(
        oai,
        "generate_text",
        lambda *a, **kw: (
            '{"verdict":"real","confidence":0.92,"explanation":"Comunicación periódica sospechosa.","recommendation":"Bloquear destino.","severity_adjustment":0}',
            "gpt-6-luna",
        ),
    )
    s = LLMSettings(provider="openai", base_url="https://api.openai.com/v1", model="gpt-6-luna")
    model = build_chat_model(s)
    v = LLMAnalyzer(s, model).analyze({"tipo_hallazgo": "beaconing", "evidencia_calculada": {"cv": 0.02}})
    assert v is not None and v.verdict == "real" and v.confidence == 0.92


def test_audit_export_csv_and_json(app_client, admin_headers, make_user):
    r_csv = app_client.get(f"{API}/audit/export?format=csv", headers=admin_headers)
    assert r_csv.status_code == 200
    assert "text/csv" in r_csv.headers["content-type"]
    assert "event_type" in r_csv.text

    r_json = app_client.get(f"{API}/audit/export?format=json", headers=admin_headers)
    assert r_json.status_code == 200
    assert isinstance(r_json.json(), list)

    # Analista no tiene audit:export
    analyst = make_user("sin_export_audit", "analyst")
    assert app_client.get(f"{API}/audit/export?format=csv", headers=analyst).status_code == 403



def test_serverless_bundled_demo_dataset(app_client, admin_headers, monkeypatch, tmp_path):
    """En producción serverless (Vercel), si DATASET_DIR está vacío, usa el dataset demo empaquetado."""
    from sqlalchemy import delete, func, select

    from app.core.config import get_settings
    from app.db.session import new_session
    from app.models import Alert, Finding, FirewallLog, IngestRun
    from app.services import settings_service

    empty_dir = tmp_path / "empty_dataset"
    empty_dir.mkdir()
    monkeypatch.setenv("DATASET_DIR", str(empty_dir))
    monkeypatch.setenv("SERVERLESS", "true")
    get_settings.cache_clear()

    db = new_session()
    try:
        max_log = db.execute(select(func.coalesce(func.max(FirewallLog.id), 0))).scalar_one()
        max_finding = db.execute(select(func.coalesce(func.max(Finding.id), 0))).scalar_one()
        max_alert = db.execute(select(func.coalesce(func.max(Alert.id), 0))).scalar_one()
        max_run = db.execute(select(func.coalesce(func.max(IngestRun.id), 0))).scalar_one()
        prev_det = settings_service.get_setting(db, "detection")
    finally:
        db.close()

    try:
        st = app_client.get(f"{API}/ingest/status", headers=admin_headers)
        assert st.status_code == 200
        assert st.json()["dataset_available"] is True

        res = app_client.post(
            f"{API}/ingest/dataset",
            headers=admin_headers,
            json={"rebase_time": True, "max_rows": 500},
        )
        assert res.status_code == 200, res.text
        run = res.json()
        assert run["status"] == "success"
        assert run["trigger"] == "dataset"
        assert run["logs_inserted"] == 500
        assert run["filename"] == "demo_ctu13.binetflow.gz"

        st2 = app_client.get(f"{API}/ingest/status", headers=admin_headers).json()
        assert st2["dataset_loaded"] is True
    finally:
        monkeypatch.delenv("SERVERLESS", raising=False)
        get_settings.cache_clear()
        db = new_session()
        try:
            db.execute(delete(Alert).where(Alert.id > max_alert))
            db.execute(delete(Finding).where(Finding.id > max_finding))
            db.execute(delete(FirewallLog).where(FirewallLog.id > max_log))
            db.execute(delete(IngestRun).where(IngestRun.id > max_run))
            settings_service.put_setting(db, "detection", prev_det)
            db.commit()
        finally:
            db.close()
