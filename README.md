# Think Robotics Customer Knowledge Graph

**CODERED '26 (E-Cell BMSIT&M, Bengaluru) · Track 6: Think Robotics · PS-01: Customer Knowledge Graph**

A single-port web app. It resolves **226 fragmented raw records** from 5 noisy source systems into **48 golden corporate accounts** plus **12 net-new prospects**. It verifies GSTINs offline with the official Luhn mod-36 check, keeps field-level provenance for every value, and runs four evidence-backed B2B sales workflows on top of the resulting knowledge graph.

> All customers, contacts, invoices, tickets and public signals are **synthetic demo data** generated deterministically (`random.seed(2026)`). GSTIN checks are **offline format + mod-36 checksum only**. Confirming that a GSTIN is actively registered requires the official GSTN portal.

---

## Run it (one command)

| OS | Command |
|---|---|
| macOS / Linux | `./run.sh` |
| Windows | `run.bat` |
| Manual | `pip install -r requirements.txt && uvicorn backend.main:app --port 8000` |
| Docker | `docker build -t think-robotics-kg . && docker run -p 8000:8000 think-robotics-kg` |

Then open **http://127.0.0.1:8000**. The pre-built UI ships in `frontend/dist/`, so **only Python 3.10+ is needed**. If `data/knowledge_graph.db` is missing, it is re-seeded automatically on startup.

Rebuild the UI (optional): `cd frontend && npm install && npm run build`
Run tests: `python -m pytest backend/tests -v`

---

## 90-second judge demo

1. **Command Center** (`/`): 226 raw records → 48 accounts. Resolution Trust Score, **Over-Merged Clusters = 0**, 5 quarantined GSTINs, priority signals.
2. **Account Brief** (`/briefs/1`): Vayu Autonomous Systems. Three state GSTIN branches (KA 29 · MH 27 · TS 36) under one PAN, each with a mod-36 badge. An open Jetson RMA friction banner appears *before* the upsell. Click any **[EV-xxxx]** chip and the Provenance Inspector opens.
3. **Knowledge Graph** (`/graph?account=1`): radial ego-graph of branches, contacts, categories, tickets, public triggers and Next-Need nodes.
4. **Territory Query** (`/territory`): type *"Karnataka and Pune accounts buying NVIDIA Jetson with spend > 5L"*. It becomes editable filter pills over SQLite FTS5.
5. **Resolution & Audit** (`/resolution`): ground-truth P/R/F1 and the must-not-merge trap table. Approve, Reject or Split live; metrics recompute instantly.
6. **Live Ingestion Sandbox** (`/ingest`): click the 3 presets:
   - **Multi-State PAN Branch Match**: a new Tamil Nadu GSTIN links to Vayu as a 4th branch.
   - **Shared-Freemail Trap**: two buyers using `procurement@gmail.com` stay separate.
   - **Funding + ROS2 Hiring**: fires a Prototyping-to-Production signal.

Press **Reset** in the top bar (`POST /api/admin/reset`) between demos.

---

## Architecture

```
5 raw sources ──► GSTIN engine ──► Entity Resolution ──► Survivorship ──► SQLite + FTS5 ──► NetworkX KG ──► FastAPI ──► React SPA
(CRM, ERP GST,     (mod-36,         (blocking, scoring,    (source trust,    (golden accounts,   (typed nodes,    (/api/*)    (Tailwind v4,
 Support, RFQ,      PAN decode,      PAN guardrail,         lineage)          FTS index)          layouts)                     xyflow v12,
 Public evidence)   quarantine)      bridge pruning)                                                                            Recharts)
```

| Module | Responsibility |
|---|---|
| `backend/gstin_utils.py` | Luhn mod-36 check digit, 15-char structural validation, state-code and PAN 4th-char decoders, exact diagnostics (`Checksum mismatch: expected X, got Y`) |
| `backend/seed_data.py` | Deterministic Think Robotics catalog + Indian B2B universe across real hubs and PINs, with labelled ground-truth stress cases |
| `backend/entity_resolution.py` | Normalization, blocking (`pan`, `corp_domain`, `state+prefix`, `phone`), explainable scoring, hard `CONFLICTING_VALID_PAN` negative, bridge-edge pruning, PAN-conflict safety split, evaluation harness |
| `backend/survivorship.py` | Field-level golden values: ERP(5) > CRM(4) > Support(3) > RFQ(2) > Public(1), recency tie-break, with `competing_values[]` lineage |
| `backend/pipeline.py` | Orchestration, stable account IDs, SQLite persistence, FTS5 indexing, cached state |
| `backend/graph_engine.py` | NetworkX graph (ACCOUNT, GSTIN_BRANCH, CONTACT, HARDWARE_CATEGORY, SUPPORT_TICKET, PUBLIC_SIGNAL, NEXT_NEED, HUB) and deterministic non-overlapping layouts |
| `backend/workflows.py` | Account Briefs, Territory Queries (NL parser + facets), Lead Discovery (4-factor fit), Next-Need Signals (4 rules + support gating) |
| `backend/database.py` | Schema, FTS5 virtual table, `sanitize_fts_query` (strips operators, quotes every token with prefix `*`) |
| `backend/main.py` | FastAPI app, lifespan auto-seed, routers, single-port SPA serving with `/api/*` 404s |

### Scoring weights (0–1, additive, capped)
Exact valid GSTIN **+0.98** · same PAN across states **+0.92** · corporate domain **+0.48** · name similarity (token-set + SequenceMatcher) **≤ +0.38** · direct non-shared phone **+0.25** · same city+PIN **+0.08** (corroborating only).
Auto-merge ≥ 0.72 · human review 0.55–0.72 · bridge edges < 0.85 between two multi-record sub-clusters are pruned.
**Hard negative:** two valid GSTINs with different PANs → score 0. Freemail and reseller domains and shared phones are never used as identity.

---

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness + counts |
| GET | `/api/dashboard` | Command Center KPIs, trust, hub revenue, priority signals |
| GET | `/api/search?q=` | FTS5 search across accounts, GSTINs, EV/SRC ids |
| GET | `/api/accounts?kind=` | Golden accounts / prospects |
| GET | `/api/briefs/{id}` | **Workflow 1**: Account Brief (`?enhance=true` uses an optional LLM if a key is set) |
| GET | `/api/briefs/{id}/bundle` | JSON evidence bundle download |
| POST | `/api/territory/query` | **Workflow 2**: `{query, facets?}` NL → facets → results |
| GET | `/api/territory/summary` | Territory KPIs and example queries |
| GET | `/api/leads/discover` | **Workflow 3**: Net-new prospects + expansion whitespace |
| POST | `/api/leads/{lead_id}/promote` | Promote a prospect into the active graph |
| GET | `/api/leads/{lead_id}/outreach` | Evidence-cited cold outreach brief |
| GET | `/api/signals/next-need` | **Workflow 4**: Next-Need Signals |
| GET | `/api/graph/overview` · `/api/graph/ego/{id}` · `/api/graph/territory?region=` | Knowledge-graph views |
| GET | `/api/evidence/{EV-xxxx or SRC-xxxx}` | Provenance: raw record, GSTIN check, ER edges, survivorship wins |
| GET | `/api/resolution/metrics` | Precision, Recall, F1, Purity, **Over-Merged**, Auto-Merged, Pending, Flagged |
| GET | `/api/resolution/queue` · `/invalid-gstins` · `/cluster/{id}` · `/lineage/{id}` | Governance views |
| POST | `/api/resolution/approve` · `/reject` · `/split` | Human-in-the-loop decisions (instant recompute) |
| POST | `/api/gstin/validate` | Validate any GSTIN |
| GET / POST | `/api/ingest/presets` · `/api/ingest` | Live ingestion (`records`, `csv` or `preset`) |
| POST | `/api/admin/reset` | Restore the deterministic baseline |

Optional LLM polish: set `OPENAI_API_KEY` or `GEMINI_API_KEY`. Without a key, everything runs 100% offline.

*CODERED '26*
