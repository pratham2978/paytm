# Paytm Saathi Claims — Architecture

```mermaid
flowchart TD
    U["Customer / Agent / Admin"] --> WEB["React + Vite Frontend (web/)"]
    WEB -->|"REST API + Socket.IO (JWT)"| API["Node.js + Express API (api/, :8000)"]
    API -->|"pg pool + RLS context"| DB["Supabase PostgreSQL + pgvector"]
    API -->|"Signed URLs / private bucket"| ST["Supabase Storage (claim-files)"]
    API -->|"HTTP + X-Internal-Api-Key"| AI["Python FastAPI AI Engine (ai/, :8001)"]
    AI --> GROQ["Groq API (LLM)"]
    AI --> SARVAM["Sarvam AI (STT / TTS)"]
    AI --> CV["OpenCV + OCR + optional Gemini Vision"]
```

## Trust Boundaries

- **Browser → Node.js API:** Authenticated via JWT; rate-limited (`300/15m` global, `10/15m` login); CORS restricted to `WEB_ORIGIN`.
- **Node.js API → Python AI:** Authenticated via shared `X-Internal-Api-Key`; AI service is internal-only and never writes to claim tables.
- **Node.js API → Supabase:** Parameterized SQL, transaction-local `app.current_user_id` / `app.current_user_role` for RLS, plus API-level ownership checks.
- **Auditability:** Append-only `audit_logs` linked via SHA-256 hash chain (`public.append_audit_log` / `public.verify_audit_chain`).
