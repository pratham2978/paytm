# Paytm Saathi Claims — Deployment Guide

## Architecture

```text
Browser
   |
   v
React + Vite (Nginx)
   |
   v
Node.js + Express API (:8000)
   |
   +----> Supabase PostgreSQL
   +----> Supabase Storage (private: claim-files)
   +----> Python FastAPI AI Engine (:8001, internal only)
                |
                +----> Gemini
                +----> Sarvam AI
```

## Required Configuration

### Node API (`api/.env`)

- `DATABASE_URL`
- `JWT_SECRET` (≥ 32 chars)
- `INTERNAL_API_KEY` (≥ 32 chars, matches AI)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `AI_SERVICE_URL`

### Python AI Engine (`ai/.env`)

- `INTERNAL_API_KEY` (≥ 32 chars, matches API)
- `GEMINI_API_KEY`
- `SARVAM_API_KEY` (for live STT/TTS)
- `AI_DATABASE_URL` (read-only PostgreSQL role recommended for RAG)

### React Frontend (`web/.env.production`)

- `VITE_API_URL`
- `VITE_SOCKET_URL`

## Deployment Sequence

1. Configure production environment variables.
2. Run `cd api && node scripts/preflight.js`.
3. Run `cd ai && python scripts/preflight.py`.
4. Verify Supabase connectivity.
5. Start the Python AI engine (`uvicorn app.main:app --port 8001`).
6. Start the Node API (`npm start`).
7. Build and deploy the React frontend (`npm run build`).
8. Verify `GET /api/v1/health/live` and `GET /api/v1/health/ready`.
9. Verify authenticated customer access, agent access, document upload, and audit integrity.

## Rollback

1. Stop routing traffic to the new release.
2. Restore the previous application build.
3. Verify database connectivity and `GET /api/v1/audit/verify`.
4. Do not reverse claim decisions or audit events manually.
