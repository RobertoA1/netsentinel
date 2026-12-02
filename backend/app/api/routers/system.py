from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import __version__
from app.core.config import get_settings
from app.core.deps import AuditCtx, audited, require_admin_or_key
from app.db.session import get_db
from app.services import maintenance, settings_service
from app.services.llm.health import ollama_reachable
from app.services.llm.openai_client import is_openai_configured

router = APIRouter(tags=["system"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    cfg = get_settings()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    llm_ok = False
    llm_provider = "ollama"
    if db_ok:
        try:
            llm_cfg = settings_service.get_setting(db, "llm")
            llm_provider = llm_cfg.provider
            llm_ok = ollama_reachable(llm_cfg)
        except Exception:
            llm_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "db": db_ok,
        "llm": llm_ok,
        "llm_provider": llm_provider,
        "chatbot_ready": is_openai_configured(),
        "chatbot_model": cfg.openai_model,
        "version": __version__,
    }


@router.post("/maintenance/purge")
def purge(db: Session = Depends(get_db), _=Depends(require_admin_or_key()),
          audit: AuditCtx = Depends(audited("execute", "audit", "maintenance"))):
    res = maintenance.purge(db)
    audit.set(None, "Purga de retención ejecutada", res)
    return res
