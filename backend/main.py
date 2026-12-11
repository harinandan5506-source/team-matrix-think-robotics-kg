"""FastAPI application: /api/* routers + single-port SPA serving."""
from __future__ import annotations

import csv
import io
import json
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator, Optional

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import database as db
from . import graph_engine, workflows
from .gstin_utils import HONESTY_BADGE, validate_gstin
from .pipeline import bootstrap, get_state, ingest_records, run_pipeline
from .seed_data import demo_presets

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "frontend" / "dist"
STATIC_EXT = (".js", ".css", ".png", ".svg", ".map", ".ico", ".woff2", ".woff", ".ttf", ".jpg", ".jpeg", ".webp", ".json", ".txt")


def get_conn() -> Iterator[Any]:
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = db.connect()
    try:
        bootstrap(conn)
    finally:
        conn.close()
    yield


app = FastAPI(title="Think Robotics Customer Knowledge Graph", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
api = APIRouter(prefix="/api")


# ----------------------------------------------------------------------------- models
class TerritoryRequest(BaseModel):
    query: str = ""
    facets: Optional[list[dict[str, Any]]] = None


class PairRequest(BaseModel):
    rec_a: str
    rec_b: str
    note: Optional[str] = None


class SplitRequest(BaseModel):
    record_id: str


class GstinRequest(BaseModel):
    gstin: str


class IngestRequest(BaseModel):
    records: Optional[list[dict[str, Any]]] = None
    csv: Optional[str] = None
    preset: Optional[str] = None
    source: Optional[str] = Field(default=None, description="Default source for CSV rows")


# ----------------------------------------------------------------------------- core
@api.get("/health")
def health(conn=Depends(get_conn)):
    st = get_state(conn)
    return {"status": "ok", "version": st.version, "raw_records": len(st.records), "accounts": len(st.active_accounts()),
            "over_merged_clusters": st.metrics.get("over_merged_clusters"), "badge": HONESTY_BADGE,
            "time": datetime.now().isoformat(timespec="seconds")}


@api.get("/dashboard")
def dashboard(conn=Depends(get_conn)):
    return workflows.dashboard(conn, get_state(conn))


@api.get("/accounts")
def accounts(kind: Optional[str] = None, conn=Depends(get_conn)):
    st = get_state(conn)
    out = []
    for a in st.accounts.values():
        if kind and a["kind"] != kind:
            continue
        out.append({k: a[k] for k in ("account_id", "kind", "name", "vertical", "region", "city", "area", "pin", "lifetime_revenue",
                                      "health", "open_critical", "open_high", "last_order_date")} | {"branches": len(a["gstin_branches"])})
    return {"accounts": out}


@api.get("/search")
def search(q: str = "", conn=Depends(get_conn)):
    st = get_state(conn)
    ql = q.strip()
    hits: list[dict[str, Any]] = []
    up = ql.upper()
    if up.startswith(("EV-", "SRC-")):
        rid = st.ev_index.get(up) if up.startswith("EV-") else (up if up in st.records else None)
        if rid:
            hits.append({"type": "evidence", "id": up, "label": f"{up} · {st.records[rid]['source']}", "account_id": st.account_of.get(rid)})
    if len(up) == 15:
        for a in st.accounts.values():
            if any(b["gstin"] == up for b in a["gstin_branches"]):
                hits.append({"type": "account", "id": a["account_id"], "label": a["name"], "sub": f"GSTIN {up}", "kind": a["kind"]})
    ids = db.fts_search(conn, ql, limit=10) if ql else []
    for aid in ids:
        a = st.accounts.get(aid)
        if a and a["kind"] != "unresolved":
            hits.append({"type": "account", "id": aid, "label": a["name"], "sub": f"{a['vertical']} · {a['region']}", "kind": a["kind"]})
    return {"query": q, "fts_query": db.sanitize_fts_query(ql), "hits": hits[:12]}


# ----------------------------------------------------------------------------- workflow 1
@api.get("/briefs/{account_id}")
def brief(account_id: int, enhance: bool = False, conn=Depends(get_conn)):
    res = workflows.account_brief(get_state(conn), account_id, enhance)
    if not res:
        raise HTTPException(404, f"Account {account_id} not found")
    return res


@api.get("/briefs/{account_id}/bundle")
def brief_bundle(account_id: int, conn=Depends(get_conn)):
    st = get_state(conn)
    res = workflows.account_brief(st, account_id)
    if not res:
        raise HTTPException(404, f"Account {account_id} not found")
    ev = {}
    for e in res["evidence_ids"]:
        rid = st.ev_index.get(e) or (e if e in st.records else None)
        if rid:
            ev[e] = st.records[rid]
    bundle = {"generated_at": datetime.now().isoformat(timespec="seconds"), "badge": HONESTY_BADGE,
              "account": res["account"], "gstin_branches": res["gstin_branches"], "meeting_prep": res["meeting_prep"],
              "signals": res["signals"], "lineage": res["lineage"], "evidence": ev}
    return JSONResponse(bundle, headers={"Content-Disposition": f'attachment; filename="account-{account_id}-evidence.json"'})


# ----------------------------------------------------------------------------- workflow 2
@api.get("/territory/summary")
def territory_summary(conn=Depends(get_conn)):
    return workflows.territory_summary(conn, get_state(conn))


@api.post("/territory/query")
def territory_query(req: TerritoryRequest, conn=Depends(get_conn)):
    return workflows.territory_query(conn, get_state(conn), req.query, req.facets)


@api.get("/territory/parse")
def territory_parse(q: str = ""):
    facets, text = workflows.parse_territory_query(q)
    return {"facets": facets, "text": text, "fts_query": db.sanitize_fts_query(text)}


# ----------------------------------------------------------------------------- workflow 3
@api.get("/leads/discover")
def leads(conn=Depends(get_conn)):
    return workflows.discover_leads(get_state(conn))


@api.post("/leads/{lead_id}/promote")
def promote(lead_id: str, conn=Depends(get_conn)):
    st = get_state(conn)
    lead = workflows.find_lead(st, lead_id)
    if not lead:
        raise HTTPException(404, "Lead not found")
    if not lead["promotable"]:
        raise HTTPException(400, "Only net-new prospects can be promoted")
    acc = st.accounts[lead["account_id"]]
    conn.execute("INSERT OR REPLACE INTO promotions(anchor, promoted_at) VALUES (?, ?)", (acc["anchor"], datetime.now().isoformat()))
    conn.commit()
    metrics = run_pipeline(conn)
    st2 = get_state(conn)
    return {"promoted": True, "account_id": lead["account_id"], "name": st2.accounts[lead["account_id"]]["name"],
            "kind": st2.accounts[lead["account_id"]]["kind"], "metrics": metrics}


@api.get("/leads/{lead_id}/outreach")
def outreach(lead_id: str, conn=Depends(get_conn)):
    res = workflows.outreach_brief(get_state(conn), lead_id)
    if not res:
        raise HTTPException(404, "Lead not found")
    return res


# ----------------------------------------------------------------------------- workflow 4
@api.get("/signals/next-need")
def signals(conn=Depends(get_conn)):
    return workflows.next_need_signals(get_state(conn))


# ----------------------------------------------------------------------------- graph
@api.get("/graph/overview")
def graph_overview(conn=Depends(get_conn)):
    return graph_engine.overview(get_state(conn))


@api.get("/graph/ego/{account_id}")
def graph_ego(account_id: int, conn=Depends(get_conn)):
    res = graph_engine.ego_graph(get_state(conn), account_id)
    if not res:
        raise HTTPException(404, "Account not in graph")
    return res


@api.get("/graph/territory")
def graph_territory(region: Optional[str] = None, conn=Depends(get_conn)):
    return graph_engine.territory_graph(get_state(conn), region)


# ----------------------------------------------------------------------------- evidence & provenance
def _record_title(r: dict[str, Any]) -> str:
    p = r["payload"]
    return {
        "ERP_GST_INVOICE": f"Invoice {p.get('invoice_no')} · {workflows.inr(p.get('amount', 0))}",
        "SUPPORT_TICKET": f"{p.get('ticket_no')} · {p.get('severity')} · {p.get('subject')}",
        "WEB_RFQ": f"{p.get('rfq_no')} · {p.get('status')}",
        "PUBLIC_EVIDENCE": f"{p.get('kind')}: {p.get('title')}",
        "CRM_MASTER": f"CRM account record · {r.get('name')}",
    }.get(r["source"], r["record_id"])


@api.get("/evidence/{evidence_id}")
def evidence(evidence_id: str, conn=Depends(get_conn)):
    st = get_state(conn)
    eid = evidence_id.upper()
    rid = st.ev_index.get(eid) if eid.startswith("EV-") else (eid if eid in st.records else None)
    if not rid:
        raise HTTPException(404, f"Evidence {evidence_id} not found")
    r = st.records[rid]
    aid = st.account_of.get(rid)
    acc = st.accounts.get(aid) if aid else None
    links = [dict(p) for p in st.pairs if rid in (p["rec_a"], p["rec_b"])][:8]
    for p in links:
        other = p["rec_b"] if p["rec_a"] == rid else p["rec_a"]
        p.update({"other": other, "other_source": st.records[other]["source"], "other_name": st.records[other].get("name")})
    won = [v for v in (acc["lineage"].values() if acc else []) if v["source_record_id"] == rid]
    return {"id": eid, "record_id": rid, "ev": f"EV-{r['seq']:04d}", "source": r["source"], "title": _record_title(r),
            "record": r, "account": {"account_id": acc["account_id"], "name": acc["name"], "kind": acc["kind"]} if acc else None,
            "gstin_check": validate_gstin(r["gstin"]) if r.get("gstin") else None, "resolution_links": links,
            "survivorship_wins": won, "badge": HONESTY_BADGE}


# ----------------------------------------------------------------------------- resolution governance
def _metrics_payload(conn) -> dict[str, Any]:
    st = get_state(conn)
    return {**st.metrics, "pruned_edges": st.pruned}


@api.get("/resolution/metrics")
def resolution_metrics(conn=Depends(get_conn)):
    return _metrics_payload(conn)


def _rec_summary(st, rid: str) -> dict[str, Any]:
    r = st.records[rid]
    aid = st.account_of.get(rid)
    return {"record_id": rid, "ev": f"EV-{r['seq']:04d}", "source": r["source"], "name": r.get("name"), "gstin": r.get("gstin"),
            "email": r.get("email"), "phone": r.get("phone"), "city": r.get("city"), "pin": r.get("pin"),
            "account_id": aid, "account_name": st.accounts[aid]["name"] if aid in st.accounts else None,
            "account_kind": st.accounts[aid]["kind"] if aid in st.accounts else None}


@api.get("/resolution/queue")
def resolution_queue(conn=Depends(get_conn)):
    st = get_state(conn)
    items = []
    for p in st.pairs:
        if p["band"] != "review" or p["status"] != "system":
            continue
        if st.account_of.get(p["rec_a"]) == st.account_of.get(p["rec_b"]):
            continue
        items.append({**p, "a": _rec_summary(st, p["rec_a"]), "b": _rec_summary(st, p["rec_b"])})
    decided = [p for p in st.pairs if p["status"] in ("approved", "rejected", "split")]
    rows = conn.execute("SELECT * FROM review_decisions ORDER BY id DESC LIMIT 30").fetchall()
    return {"pending": items, "decided": decided, "history": [dict(r) for r in rows]}


@api.get("/resolution/invalid-gstins")
def invalid_gstins(conn=Depends(get_conn)):
    st = get_state(conn)
    return {"items": [{**i, "account_id": st.account_of.get(i["record_id"]),
                       "account_name": st.accounts.get(st.account_of.get(i["record_id"]), {}).get("name")} for i in st.invalid_gstins]}


@api.get("/resolution/cluster/{account_id}")
def cluster(account_id: int, conn=Depends(get_conn)):
    st = get_state(conn)
    acc = st.accounts.get(account_id)
    if not acc:
        raise HTTPException(404, "Account not found")
    members = set(acc["record_ids"])
    edges = [p for p in st.pairs if p["rec_a"] in members and p["rec_b"] in members]
    return {"account_id": account_id, "name": acc["name"], "members": [_rec_summary(st, r) for r in acc["record_ids"]],
            "edges": edges, "lineage": acc["lineage"], "gstin_branches": acc["gstin_branches"]}


@api.get("/resolution/lineage/{account_id}")
def lineage(account_id: int, conn=Depends(get_conn)):
    st = get_state(conn)
    acc = st.accounts.get(account_id)
    if not acc:
        raise HTTPException(404, "Account not found")
    return {"account_id": account_id, "name": acc["name"], "lineage": acc["lineage"]}


def _decide(conn, action: str, a: Optional[str], b: Optional[str], note: Optional[str]) -> dict[str, Any]:
    st = get_state(conn)
    for r in (a, b):
        if r and r not in st.records:
            raise HTTPException(404, f"Record {r} not found")
    conn.execute("INSERT INTO review_decisions(action, rec_a, rec_b, note, created_at) VALUES (?,?,?,?,?)",
                 (action, a, b, note, datetime.now().isoformat(timespec="seconds")))
    conn.commit()
    run_pipeline(conn)
    st2 = get_state(conn)
    return {"ok": True, "action": action, "metrics": _metrics_payload(conn),
            "accounts": {r: st2.account_of.get(r) for r in (a, b) if r}}


@api.post("/resolution/approve")
def approve(req: PairRequest, conn=Depends(get_conn)):
    return _decide(conn, "approve", *sorted((req.rec_a, req.rec_b)), req.note)


@api.post("/resolution/reject")
def reject(req: PairRequest, conn=Depends(get_conn)):
    return _decide(conn, "reject", *sorted((req.rec_a, req.rec_b)), req.note)


@api.post("/resolution/split")
def split(req: SplitRequest, conn=Depends(get_conn)):
    st = get_state(conn)
    if req.record_id not in st.records:
        raise HTTPException(404, "Record not found")
    aid = st.account_of.get(req.record_id)
    mates = [r for r in st.accounts[aid]["record_ids"] if r != req.record_id] if aid else []
    if not mates:
        raise HTTPException(400, "Record is already a singleton cluster")
    return _decide(conn, "split", req.record_id, None, json.dumps(mates))


@api.post("/gstin/validate")
def gstin_validate(req: GstinRequest):
    return validate_gstin(req.gstin)


# ----------------------------------------------------------------------------- ingestion
@api.get("/ingest/presets")
def presets():
    return {"presets": demo_presets()}


def _parse_csv(text: str, default_source: Optional[str]) -> list[dict[str, Any]]:
    out = []
    for row in csv.DictReader(io.StringIO(text.strip())):
        rec: dict[str, Any] = {}
        payload: dict[str, Any] = {}
        for k, v in row.items():
            if k is None:
                continue
            k = k.strip()
            v = (v or "").strip()
            if not v:
                continue
            if k == "payload":
                try:
                    payload.update(json.loads(v))
                except json.JSONDecodeError:
                    payload["note"] = v
            elif k.startswith("payload."):
                key = k.split(".", 1)[1]
                try:
                    payload[key] = float(v) if key in ("amount", "est_value", "confidence") else v
                except ValueError:
                    payload[key] = v
            else:
                rec[k] = v
        rec.setdefault("source", default_source or "WEB_RFQ")
        rec["payload"] = payload
        out.append(rec)
    return out


@api.post("/ingest")
def ingest(req: IngestRequest, conn=Depends(get_conn)):
    items: list[dict[str, Any]] = []
    if req.preset:
        p = next((x for x in demo_presets() if x["id"] == req.preset), None)
        if not p:
            raise HTTPException(404, "Unknown preset")
        items = p["records"]
    elif req.records:
        items = req.records
    elif req.csv:
        items = _parse_csv(req.csv, req.source)
    if not items:
        raise HTTPException(400, "Provide records, csv or preset")
    if len(items) > 200:
        raise HTTPException(400, "Max 200 records per ingest")
    before = get_state(conn)
    before_metrics = dict(before.metrics)
    before_sigs = {(s["account_id"], s["rule"]) for s in workflows.next_need_signals(before)["signals"]}
    before_branches = {a["account_id"]: {b["gstin"] for b in a["gstin_branches"]} for a in before.accounts.values()}
    inserted = ingest_records(conn, items)
    run_pipeline(conn)
    st = get_state(conn)
    results, affected = [], set()
    for ins in inserted:
        rid = ins["record_id"]
        aid = st.account_of.get(rid)
        acc = st.accounts.get(aid)
        affected.add(aid)
        mates = [m for m in acc["record_ids"] if m != rid and not st.records[m]["ingested"]] if acc else []
        links = sorted([p for p in st.pairs if rid in (p["rec_a"], p["rec_b"])], key=lambda p: -p["score"])[:4]
        g = (ins["gstin_check"] or {}).get("gstin")
        new_branch = bool(acc and ins["gstin_check"] and ins["gstin_check"]["valid"] and g not in before_branches.get(aid, set())
                          and len(before_branches.get(aid, set())) > 0)
        results.append({**ins, "account_id": aid, "account_name": acc["name"] if acc else None, "account_kind": acc["kind"] if acc else None,
                        "merged_into_existing": bool(mates), "existing_records_in_cluster": len(mates), "new_gstin_branch": new_branch,
                        "links": links})
    after_sigs = workflows.next_need_signals(st)["signals"]
    fired = [s for s in after_sigs if s["account_id"] in affected and (s["account_id"], s["rule"]) not in before_sigs]
    return {"ingested": results, "metrics_before": before_metrics, "metrics_after": st.metrics, "signals_fired": fired,
            "affected_accounts": sorted(a for a in affected if a)}


@api.post("/admin/reset")
def reset(conn=Depends(get_conn)):
    metrics = bootstrap(conn, force=True)
    return {"reset": True, "metrics": metrics}


app.include_router(api)

# ----------------------------------------------------------------------------- single-port SPA serving
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(DIST / "assets")), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(404, "API route not found")
    target = (DIST / full_path).resolve()
    if full_path and target.is_file() and DIST.resolve() in target.parents:
        return FileResponse(str(target))
    if full_path.lower().endswith(STATIC_EXT):
        raise HTTPException(404, "Static asset not found")
    index = DIST / "index.html"
    if not index.is_file():
        return JSONResponse({"detail": "Frontend not built. Run `cd frontend && npm install && npm run build`.", "api": "/api/health"},
                            status_code=503)
    return FileResponse(str(index))
