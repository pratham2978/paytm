# Paytm Saathi Claims — Demo Runbook

## Before the Demo

- Start Python AI engine (`cd ai && .\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001`).
- Start Node.js API (`cd api && npm run dev`).
- Start React frontend (`cd web && npm run dev`).
- Verify `GET http://localhost:8000/api/v1/health/live` and `GET http://localhost:8000/api/v1/health/ready`.
- Verify `GET http://localhost:8001/ai/health`.
- Confirm demo accounts are seeded (`npm run seed:passwords`).

## Demo Sequence

1. **Bharosa landing page:** Open `http://localhost:5173` and click **Open Claims App** (`/app.html`).
2. **Customer login:** Sign in as `customer@saathi.demo` and open claim `SAATHI-DEMO-001`.
3. **Document & photo verification:** Upload a vehicle photo; show quality score ($Q$), OCR vs Gemini readings, and deterministic outcome (`RETAKE`, `HUMAN_REVIEW`, or `ACCEPT_FOR_VERIFICATION` — clarify this is *not* claim approval).
4. **AI assistant:** Ask `"Mera claim kaha tak pahucha?"` and show the live PostgreSQL status response.
5. **Voice assistant:** Record or play Hindi speech via Sarvam (`saaras:v4` / `bulbul:v4-flash`) and demonstrate editable transcript review.
6. **Agent operations review:** Sign in as `agent@saathi.demo`, open the queue, and submit a human review decision with remarks.
7. **Audit chain verification:** Sign in as `admin@saathi.demo`, open `/app/audit` (or `/app/claims/:claimId/audit`), and click **Re-verify chain**.
