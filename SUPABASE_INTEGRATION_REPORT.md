# Paytm Saathi Claims — Node.js + Supabase Integration Report

**Date:** 2026-12-19  
**Project Ref:** `glfuqicpgrbmuhwodzto` (`eu-west-1`, Session Pooler port `5432`)  
**Overall Status:** **PARTIAL / LIVE DB BLOCKED** (schema & seed verified directly in Supabase SQL Editor during Phase 1; live Node.js → Supabase execution is currently blocked in this sandbox and by missing `SUPABASE_SERVICE_ROLE_KEY`).

## Tests Performed & Status

| Check | Status | Actual Output / Reason |
| :--- | :--- | :--- |
| Schema & seed in Supabase SQL Editor (Phase 1) | **PASS** | 13/13 tables with RLS, 18 FKs, 24 policies, `claim-files (public=false)`, 3 demo users, `SAATHI-DEMO-001 (SUBMITTED)`, `claim_events=1`, `verify_audit_chain()=true` |
| Invalid transition rejected in DB (`SUBMITTED -> UNDER_REVIEW`) | **PASS** | Trigger `trg_claims_enforce_transition` raised `invalid_parameter_value` (`22023`) |
| `api/.env` and `ai/.env` created locally | **PASS** | Fresh random `JWT_SECRET` and matching `INTERNAL_API_KEY` written; `.gitignore` protects `.env` files (no secrets exposed) |
| Node.js `npm run seed:passwords` (live DB) | **BLOCKED** | Sandbox blocks outbound DNS (`ENOTFOUND aws-1-eu-west-1.pooler.supabase.com`); unsandboxed retry was denied by user — not bypassed |
| Live Node.js → PostgreSQL queries (login, list claims, timeline, audit) | **BLOCKED** | Same network/permission blocker on live DB execution |
| Live Supabase private Storage upload / signed URL | **BLOCKED** | `SUPABASE_SERVICE_ROLE_KEY` is still empty in `api/.env` (left masked in Supabase Dashboard) |
| Node.js automated suite (`npm test`, mocked DB) | **PASS (17/17)** | Auth (200/401), RBAC (403), claim create (201), invalid transition (400), duplicate SHA-256 (409), audit entry & verify, offline chat & vision fallbacks |

## API Endpoints Audited

- `GET /health` & `GET /api/v1/health`
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- `POST /api/v1/claims`, `GET /api/v1/claims`, `GET /api/v1/claims/:id`, `GET /api/v1/claims/:id/timeline`, `PATCH /api/v1/claims/:id`
- `POST /api/v1/claims/:id/documents`, `GET /api/v1/claims/:id/documents`, `GET /api/v1/documents/:id/url`, `DELETE /api/v1/documents/:id`
- `POST /api/v1/chat/sessions`, `GET /api/v1/chat/sessions`, `GET /api/v1/chat/sessions/:id`, `POST /api/v1/chat/sessions/:id/messages`
- `POST /api/v1/voice/transcribe`, `POST /api/v1/voice/speak`
- `GET /api/v1/ops/dashboard`, `GET /api/v1/ops/claims`, `GET /api/v1/ops/claims/:id`, `POST /api/v1/ops/claims/:id/review`, `PATCH /api/v1/ops/claims/:id/assign`
- `GET /api/v1/audit`, `GET /api/v1/audit/verify`
- `POST /api/v1/internal/document-checks`

## Security & Ownership Checks

- `withTransaction(fn, user)` sets transaction-local `app.current_user_id` and `app.current_user_role` for Phase 1 RLS.
- API-level ownership and assignment checks remain enforced on every claim, document, chat session, Socket.IO room, and review route.
- No credentials, JWT secrets, or service-role keys are placed in `web/.env` or printed in logs/reports.
- Phase 1 Supabase schema and seeded data were **not** modified or overwritten.
- Phase 4 Bharosa landing page (`web/index.html`) was **not** modified.

## Remaining Blockers & Exact Next Recommended Task

1. Run `npm run seed:passwords` in your own PowerShell terminal inside `paytm-saathi-claims\api` to populate bcrypt hashes on the 3 seeded demo accounts (`customer@saathi.demo`, `agent@saathi.demo`, `admin@saathi.demo`).
2. Copy the `service_role` / secret key from Supabase Dashboard (**Project Settings → API Keys**) into `SUPABASE_SERVICE_ROLE_KEY` inside `paytm-saathi-claims\api\.env`.
3. Rotate your Supabase database password later in **Project Settings → Database** since it was pasted in chat.
4. Start the API (`npm run dev`) and verify `GET http://localhost:8000/health` returns `"database": "connected"`.
