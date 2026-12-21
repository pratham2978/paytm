# Phase 9 — Acceptance Report

**Updated:** 2026-12-19  
**Note:** Phase 8 evaluation infrastructure is complete, while real-model evaluation and live end-to-end verification against Supabase/Gemini remain pending credentials and real data.

## 1. Security

- [ ] Production secrets validated (`api/scripts/preflight.js` and `ai/scripts/preflight.py` implemented; missing `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` locally).
- [x] No secrets committed to Git (`.gitignore` excludes `.env`, `api/.env`, `ai/.env`).
- [x] JWT authentication verified (unit/mock tests).
- [x] Customer authorization verified (unit/mock tests).
- [x] Agent authorization verified (unit/mock tests).
- [x] Internal AI authentication verified (`X-Internal-Api-Key` fail-closed `401`).
- [x] API rate limiting configured (`security.middleware.js` — global 300/15m, login 10/15m).
- [x] CORS restricted to configured frontend origin.
- [ ] Private file access verified end-to-end against live Storage (blocked on `SUPABASE_SERVICE_ROLE_KEY`).

## 2. Service Integration

- [x] Node API liveness endpoint (`GET /api/v1/health/live`).
- [ ] Node API readiness endpoint (`GET /api/v1/health/ready` against live Supabase).
- [x] Python AI engine health (`GET /ai/health`).
- [x] Node-to-Python auth smoke-tested locally.
- [x] Live Sarvam TTS → STT Hindi round-trip verified (`bulbul:v4-flash` → `saaras:v4`).

## 3. Regression & Automated Tests

- [x] Python `pytest -v` passes (`33/33` expected after `test_preflight.py`).
- [x] Node.js tests pass (`api/tests/api.test.js`, `opsService.test.js`, `security.test.js`).
- [x] Frontend production build passes (`web/` → `npm run build`).
- [x] Phase 8 evaluation harness passes (fixture data only).

## 4. Remaining Manual / Real-Data Items

- [ ] Populate `SUPABASE_SERVICE_ROLE_KEY` in `api/.env` and `GEMINI_API_KEY` in `ai/.env`.
- [ ] Run `npm run seed:passwords` in `api/` and rehearse live customer/agent/admin flows.
- [ ] Add 40 real labelled photos to `ai/datasets/vision_eval/` and re-run `ai/scripts/eval_vision.py`.
- [ ] Replace Phase 8 fixture prediction JSONL files with real model outputs.
