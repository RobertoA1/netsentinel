"""Punto de entrada ASGI de FastAPI para Vercel Serverless Functions (/api/*)."""
from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("SERVERLESS", "true")
os.environ.setdefault("INGEST_DIR", "/tmp/netsentinel/ingest")
os.environ.setdefault("DATASET_DIR", "/tmp/netsentinel/dataset")
os.environ.setdefault("REPORTS_DIR", "/tmp/netsentinel/reports")
os.environ.setdefault("ML_DIR", "/tmp/netsentinel/ml")
os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")

from app.main import app  # noqa: E402

log = logging.getLogger("netsentinel.vercel")
_bootstrapped = False


def _ensure_db_ready() -> None:
    global _bootstrapped
    if _bootstrapped or os.environ.get("AUTO_INIT_DB", "true").lower() == "false":
        return
    try:
        import app.models  # noqa: F401
        from app.db.base import Base
        from app.db.seed import seed
        from app.db.session import get_engine, new_session

        Base.metadata.create_all(bind=get_engine(), checkfirst=True)
        db = new_session()
        try:
            seed(db)
        finally:
            db.close()
        _bootstrapped = True
    except Exception as exc:
        log.warning("Bootstrap de BD pospuesto: %s", type(exc).__name__)


@app.middleware("http")
async def _vercel_db_bootstrap(request, call_next):
    if not _bootstrapped:
        _ensure_db_ready()
    return await call_next(request)
