# Phase 14 — Final Hackathon Submission & Acceptance Checklist

**Updated:** 2026-12-19  
**Note:** Items are marked `[x]` only when directly executed and verified; live/cloud/deployment items remain `[ ]` until verified in the target environment.

## Acceptance Checklist (Verified vs Pending)

- [x] Project README, architecture diagram, security guide, deployment guide, and demo runbook prepared.
- [x] Automated Node.js API suite passing (`28/28`: `api.test.js` 17 + `opsService.test.js` 6 + `security.test.js` 5).
- [x] Automated Python AI suite passing (`67/67` in `ai/.venv`, Python `3.11.9`).
- [x] Frontend production build passing (`web/` → `npm run build`).
- [x] Supabase Phase 1 schema, RLS (`13/13`), private storage bucket (`claim-files`), demo seed (`SAATHI-DEMO-001`), and audit hash chain verified via SQL Editor.
- [x] Live Sarvam Hindi TTS → STT round-trip verified (`bulbul:v4-flash` → `saaras:v4`).
- [x] API & AI deployment preflight scripts pass (`node scripts/preflight.js`, `python scripts/preflight.py`).
- [x] No secrets committed to Git (`.gitignore` excludes `.env`, `api/.env`, `ai/.env`, `.env.production`).
- [ ] Playwright E2E suite executed against live running servers (`cd web && npm install -D @playwright/test && npm run test:e2e`).
- [ ] Live end-to-end Storage upload + signed URL test verified via browser/API.
- [ ] Policy PDFs ingested into `policy_chunks` and live RAG citations verified.
- [ ] Real 40-photo dataset placed in `ai/datasets/vision_eval/` and `eval_vision.py` executed.
- [ ] Real model outputs substituted for Phase 8 fixture prediction JSONL files.
- [ ] Gemini Vision key (`AIza...`) added if live dual-reader Gemini Vision is required.
- [ ] Public VPS/HTTPS deployment verified *(deferred — running locally for now)*.
- [ ] Shared dev credentials rotated after the hackathon (DB password, Supabase secret key, Sarvam key, Groq key).

## Demo Assets to Prepare Before Presenting

- 1 clear demo vehicle photo, 1 blurry photo, 1 dark photo, 1 wrong-plate photo (fictional/rights-cleared only)
- 1 sample policy document for RAG demo
- Backup screenshots of Customer, Agent, and Admin Audit dashboards
