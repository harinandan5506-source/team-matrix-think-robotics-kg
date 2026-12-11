"""SQLite schema, FTS5 index and the safe FTS5 MATCH sanitizer."""
from __future__ import annotations

import json
import os
import re
import sqlite3
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "data" / "knowledge_graph.db"


def db_path() -> Path:
    return Path(os.environ.get("KG_DB_PATH", str(DEFAULT_DB)))


SCHEMA = """
CREATE TABLE IF NOT EXISTS raw_records (
    record_id TEXT PRIMARY KEY,
    seq INTEGER NOT NULL,
    source TEXT NOT NULL,
    entity_label TEXT,
    name TEXT,
    gstin TEXT,
    email TEXT,
    phone TEXT,
    city TEXT,
    area TEXT,
    state_code TEXT,
    pin TEXT,
    contact_name TEXT,
    contact_title TEXT,
    vertical TEXT,
    website TEXT,
    event_date TEXT,
    payload TEXT NOT NULL DEFAULT '{}',
    ingested INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ground_truth_pairs (
    rec_a TEXT NOT NULL, rec_b TEXT NOT NULL, label TEXT NOT NULL, case_type TEXT NOT NULL,
    PRIMARY KEY (rec_a, rec_b)
);
CREATE TABLE IF NOT EXISTS gstin_checks (
    record_id TEXT PRIMARY KEY, gstin TEXT, valid INTEGER, report TEXT
);
CREATE TABLE IF NOT EXISTS pair_scores (
    rec_a TEXT NOT NULL, rec_b TEXT NOT NULL, score REAL NOT NULL, band TEXT NOT NULL,
    reasons TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'system',
    PRIMARY KEY (rec_a, rec_b)
);
CREATE TABLE IF NOT EXISTS review_decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, rec_a TEXT, rec_b TEXT,
    note TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_keys (
    anchor TEXT PRIMARY KEY, account_id INTEGER UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
    account_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS record_cluster (
    record_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS promotions (
    anchor TEXT PRIMARY KEY, promoted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS accounts_fts USING fts5(
    account_id UNINDEXED, name, location, vertical, products, signals, body,
    tokenize = 'unicode61 remove_diacritics 2'
);
"""


def connect(path: Path | None = None) -> sqlite3.Connection:
    p = path or db_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def set_meta(conn: sqlite3.Connection, key: str, value: Any) -> None:
    conn.execute("INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)", (key, json.dumps(value)))


def get_meta(conn: sqlite3.Connection, key: str, default: Any = None) -> Any:
    row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return json.loads(row["value"]) if row else default


_FTS_TOKEN = re.compile(r"[^\s]+")
_FTS_STRIP = re.compile(r'["()\[\]{}^:*+\\~]')
_FTS_KEYWORDS = {"AND", "OR", "NOT", "NEAR"}


def sanitize_fts_query(text: str) -> str:
    """Turn arbitrary user text into a syntax-safe FTS5 MATCH expression.

    Every FTS5 operator character is stripped, bare operator keywords are dropped,
    and each surviving token is wrapped in double quotes with a trailing ``*`` so
    hyphenated SKUs such as ``ESP32-S3`` or ``6-DOF`` become prefix phrase queries.
    Returns an empty string when nothing searchable remains.
    """
    parts: list[str] = []
    for tok in _FTS_TOKEN.findall(text or ""):
        cleaned = _FTS_STRIP.sub(" ", tok).replace("'", " ").strip(" -.,;!?/|&<>=%$#@`")
        if not cleaned or cleaned.upper() in _FTS_KEYWORDS:
            continue
        if not re.search(r"[0-9A-Za-z\u0080-￿]", cleaned):
            continue
        cleaned = re.sub(r"\s+", " ", cleaned)
        parts.append(f'"{cleaned}"*')
    return " ".join(parts)


def fts_search(conn: sqlite3.Connection, text: str, limit: int = 200) -> list[int]:
    q = sanitize_fts_query(text)
    if not q:
        return []
    rows = conn.execute(
        "SELECT account_id FROM accounts_fts WHERE accounts_fts MATCH ? ORDER BY rank LIMIT ?",
        (q, limit),
    ).fetchall()
    return [int(r["account_id"]) for r in rows]


def executemany(conn: sqlite3.Connection, sql: str, rows: Iterable[tuple]) -> None:
    conn.executemany(sql, list(rows))
