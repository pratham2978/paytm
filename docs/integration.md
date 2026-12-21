# Paytm Saathi Claims — Phase 5 Full System Integration

Existing Phase 1 (Supabase PostgreSQL), Phase 2 (Node.js API), Phase 3 (FastAPI AI engine), and Phase 4 (Bharosa landing page + React/Vite app) implementations are preserved and connected via matching HTTP, Socket.IO, and database contracts.

## Integration Contracts

| Link | Protocol | URL / Auth |
| :--- | :--- | :--- |
| React (`web`) → Node (`api`) | REST JSON | `VITE_API_URL=http://localhost:8000/api/v1` + `Authorization: Bearer <JWT>` |
| React (`web`) → Node (`api`) | Socket.IO | `VITE_SOCKET_URL=http://localhost:8000` + `auth.token` JWT |
| Node (`api`) → Supabase DB | PostgreSQL (`pg`) | `DATABASE_URL` + transaction-local `app.current_user_id` / `app.current_user_role` |
| Node (`api`) → Supabase Storage | HTTPS | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (private `claim-files` bucket) |
| Node (`api`) → Python (`ai`) | REST JSON | `AI_SERVICE_URL=http://localhost:8001` + `x-internal-api-key` |
| Python (`ai`) → Supabase DB | PostgreSQL (read-only) | `AI_DATABASE_URL` (`policy_documents` / `policy_chunks` only) |

## Secrets Setup

Generate two **separate** random secrets:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

1. Copy `api/.env.example` → `api/.env` and fill in `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `INTERNAL_API_KEY` (and optional `SARVAM_API_KEY`).
2. Copy `ai/.env.example` → `ai/.env` and set the **same** `INTERNAL_API_KEY`, plus optional `AI_DATABASE_URL`, `GEMINI_API_KEY`, and `SARVAM_API_KEY`.
3. `web/.env` contains only public URLs (`VITE_API_URL`, `VITE_SOCKET_URL`) — never put secrets in `web/`.
4. Set demo account bcrypt hashes in Supabase:
   ```powershell
   cd paytm-saathi-claims/api
   npm run seed:passwords
   ```

## Starting All Three Services

**Terminal 1 — Node.js API**
```powershell
cd paytm-saathi-claims/api
npm run dev
```

**Terminal 2 — Python AI Engine (recommended Python 3.11 venv)**
```powershell
cd paytm-saathi-claims/ai
uvicorn app.main:app --reload --port 8001
```

**Terminal 3 — React + Vite Frontend**
```powershell
cd paytm-saathi-claims/web
npm run dev
```

## Health Probes

- `GET http://localhost:8000/health` (checks PostgreSQL connectivity when `DATABASE_URL` is configured)
- `GET http://localhost:8000/api/v1/health` (API version & status)
- `GET http://localhost:8001/health` and `GET http://localhost:8001/ai/health` (AI engine)
- Landing page: `http://localhost:5173`
- Claims app: `http://localhost:5173/app.html`
