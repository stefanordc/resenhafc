"""Entrypoint serverless da API FastAPI na Vercel."""
from __future__ import annotations

import os
import sys
from pathlib import Path

if os.environ.get("VERCEL"):
    os.environ["HOME"] = "/tmp"
    Path("/tmp/.duckdb/extensions").mkdir(parents=True, exist_ok=True)

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.api_admin import app  # noqa: E402, F401
