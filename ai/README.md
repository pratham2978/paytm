# Paytm Saathi Claims — Phase 3 AI Engine (FastAPI)

Python 3.11+ FastAPI service providing RAG policy search, multilingual chat (Hindi, Marathi, Hinglish, English), document OCR extraction, OpenCV photo quality checks, Gemini Vision supplementary analysis, and Sarvam AI voice integration.

## Security Boundary

- Protected by `x-internal-api-key` matching the Node.js API.
- **Read-only** access to `policy_documents` / `policy_chunks` for RAG.
- **Never** writes directly to `claims`, `human_reviews`, or changes workflow status.
- **Never** approves/rejects claims, determines liability, or promises payout amounts.

## Run Locally

```bash
python -m venv .venv
.venv\Scripts\activate      # Windows PowerShell
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

## Run Tests

```bash
pytest
```
