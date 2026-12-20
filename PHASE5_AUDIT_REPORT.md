# Paytm Saathi Claims — Phase 5 Implementation Audit Report

**Updated:** 2026-12-19  
**Repository:** `c:\Users\sahil\Downloads\paytm\paytm-saathi-claims`  
**Overall Phase 5 Status:** **PARTIAL** — Core implementations across Phase 1–5 are in place and contract-verified; full live sign-off remains **BLOCKED** by missing Python 3.11 runtime/`ai/.venv`, missing `api/.env` and `ai/.env` credentials, and 0/40 real labelled vehicle photos.

## Priority Verification Summary

| Priority | Item | Status | Evidence |
| :--- | :--- | :--- | :--- |
| 1 | Python 3.11 & `ai/.venv` | **BLOCKED** | Only `Python 3.13.7` is installed (`C:\Users\sahil\AppData\Local\Programs\Python\Python313`); `py -0p` found no registered Pythons; `ai/.venv` does not exist; `winget.exe` is available. |
| 2 | `test_vision_trust_engine.py` | **PASS (9/9)** | Ran directly on Python 3.13.7 — all 9 deterministic tests passed. |
| 2 | `test_ai_service.py` (FastAPI `pytest`) | **BLOCKED** | Requires `fastapi`, `pydantic-settings`, `pytest` inside Python 3.11 `ai/.venv`. |
| 3 | 40-image dataset structure & loader | **PASS (structure) / BLOCKED (real eval)** | `manifest.csv` verified: `total=40` (`clear: 10, blurry: 10, dark: 10, wrong_plate: 10`, all `real_pending`). `eval_vision.py` verified CWD-independent (ran from `$env:TEMP`) and accurately reported `REAL DATASET EVALUATION: BLOCKED`. |
| 4 | Node ↔ Python API contract | **PASS** | Exact path, header (`x-internal-api-key`), request body, and response shape parity verified for `/internal/ai/chat`, `/internal/ai/analyze-document`, `/ai/vision/verify`, `/health`, `/ai/health`. |
| 4 | Secrets & `.env` readiness | **BLOCKED (live creds)** | `web/.env` exists (80 bytes, public URLs only). `api/.env` and `ai/.env` do not exist yet (no secrets printed). |
| 4 | Node.js API tests (`npm test`) | **PASS (17/17)** | All auth, RBAC, workflow, duplicate SHA-256 `409`, audit, and offline fallback tests pass. |
| 4 | Frontend build (`npm run build`) | **PASS** | Preserved Bharosa landing page (`index.html`) + React app (`app.html`) build cleanly. |

## Node ↔ Python Contract Matrix

| Endpoint | Node Caller (`api/src/services/aiClient.js`) | Python Handler | Auth Header | Match |
| :--- | :--- | :--- | :--- | :--- |
| `POST /internal/ai/chat` | `{ message, language, claimContext, history }` | `ai/app/routes/internal_ai.py` (`ChatRequest`) | `x-internal-api-key` | **PASS** |
| `POST /internal/ai/analyze-document` | `{ document_id, doc_type, storage_path, expected_vehicle_number }` | `ai/app/routes/internal_ai.py` (`AnalyzeDocumentRequest`) | `x-internal-api-key` | **PASS** |
| `POST /ai/vision/verify` | `{ image_base64, expected_vehicle_number, mime_type }` | `ai/app/routes/vision.py` (`VisionVerifyRequest`) | `x-internal-api-key` | **PASS** |
| `GET /health` & `GET /ai/health` | Health probes | `ai/app/routes/health.py` | None | **PASS** |

## Preserved Assets

- **Phase 1 Supabase DB (`glfuqicpgrbmuhwodzto`):** Untouched — 13/13 RLS tables, 18 FKs, 24 policies, private `claim-files` bucket, demo claim `SAATHI-DEMO-001`, valid audit hash chain.
- **Phase 4 Bharosa UI (`web/index.html`):** Untouched — original visual design preserved with accurate claim-status guidance.
- **No synthetic scores fabricated:** `eval/results/vision_eval_report.json` records `metrics: null` until real rights-cleared photos are added.

## Remaining Manual Actions

1. **Install Python 3.11 & create `ai/.venv`** (see exact commands in `PHASE5_TEST_RESULTS.md`).
2. **Create `api/.env` and `ai/.env`** from their `.env.example` templates with private Supabase, Gemini, Sarvam, JWT, and shared `INTERNAL_API_KEY` values, then run `npm run seed:passwords` inside `api/`.
3. **Add 40 real rights-cleared vehicle photos** into `ai/datasets/vision_eval/{clear,blurry,dark,wrong_plate}/` matching `manifest.csv`, change `source_type` from `real_pending` to `real`, and run `ai/.venv/Scripts/python.exe ai/scripts/eval_vision.py`.
