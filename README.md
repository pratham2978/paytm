# Paytm Saathi Claims

AI-powered insurance claims assistance platform that helps customers understand policy requirements, submit supporting documents, track live claim progress, and interact in Hindi, Marathi, Hinglish, or English — while keeping critical insurance decisions under backend and human control.

## Key Features

- **Bharosa Landing Page** (`web/index.html`) + **Claims App** (`web/app.html`)
- **Multilingual AI Claims Assistant** (Groq LLM + Gemini fallback + RAG policy search)
- **Sarvam AI Voice Interaction** (STT `saaras:v4` with editable transcript review + TTS `bulbul:v4-flash`)
- **Vehicle Photo & Document Verification** (OpenCV quality scoring, plate normalization, heuristic contour detection, OCR, deterministic `RETAKE` / `HUMAN_REVIEW` / `ACCEPT_FOR_VERIFICATION` rules)
- **Role-Based Dashboards** (Customer claim progress, Agent operations & human review, Admin SHA-256 audit chain)
- **Real-Time Updates** (JWT-authenticated Socket.IO rooms per claim)
- **Evaluation Harness** (`ai/evaluation/` — classification, RAG Recall@K/MRR/citation validity, tool selection, WER, threshold tuning)

## Architecture

```text
React + Vite Frontend (web/, :5173)
        |  HTTP + Socket.IO (JWT)
        v
Node.js + Express API (api/, :8000)
        |
        +---> Supabase PostgreSQL + pgvector + private Storage (claim-files)
        +---> Python FastAPI AI Engine (ai/, :8001, internal X-Internal-Api-Key)
                    +---> Groq API (LLM)
                    +---> Sarvam AI (STT / TTS)
                    +---> OpenCV + OCR + optional Gemini Vision
```

## Project Structure

```text
paytm-saathi-claims/
├── web/            # Bharosa landing page (index.html) + React/Vite app (app.html) + Playwright E2E
├── api/            # Node.js + Express + Socket.IO backend
├── ai/             # Python 3.11 FastAPI AI engine + evaluation harness + vision_eval template
├── database/       # Supabase PostgreSQL migrations (00..07), RLS, triggers, SHA-256 audit chain
├── data/           # Local folders for policy docs, claims, and photos
├── eval/           # Cross-project evaluation scripts and results
├── deployment/     # Docker Compose & Nginx templates (for optional VPS deployment)
└── docs/           # Architecture, security, deployment, demo runbook, acceptance reports
```

## Core Design Principles

1. AI never writes directly to claim tables or changes workflow state.
2. Node.js owns authentication, authorization, business rules, and database writes.
3. `ACCEPT_FOR_VERIFICATION` is **not** claim approval.
4. Mismatched or uncertain verification outcomes route to `HUMAN_REVIEW`.
5. Important operations are recorded in a tamper-evident SHA-256 audit hash chain.
6. No secrets or service-role keys are exposed to the frontend (`web/`).

## Local Development

Configure environment files from the `.env.example` templates (`api/.env`, `ai/.env`, `web/.env`). Never commit `.env` files.

```powershell
# Terminal 1 — Python AI Engine (port 8001)
cd ai
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8001

# Terminal 2 — Node.js API (port 8000)
cd api
npm run dev

# Terminal 3 — React + Vite Frontend (port 5173)
cd web
npm run dev
```

Open:
- Landing page: `http://localhost:5173`
- Claims app: `http://localhost:5173/app.html`

## Automated Tests

```powershell
# Python AI Engine (67 tests)
cd ai; .\.venv\Scripts\python.exe -m pytest -v

# Node.js API (28 tests)
cd api; npm test; node --test tests/opsService.test.js; node --test tests/security.test.js

# Frontend Production Build
cd web; npm run build
```

## Documentation

- [docs/architecture.md](docs/architecture.md)
- [docs/SECURITY.md](docs/SECURITY.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md)
- [docs/PHASE_9_ACCEPTANCE.md](docs/PHASE_9_ACCEPTANCE.md)
- [docs/PHASE_14_ACCEPTANCE.md](docs/PHASE_14_ACCEPTANCE.md)

## Disclaimer

This is a hackathon claims-assistance demonstration platform. AI-generated guidance and preliminary image checks are not substitutes for official insurance decisions or human review.
