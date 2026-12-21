# Paytm Saathi Claims — Phase 5 Test Results

**Updated:** 2026-12-19  
**Environment:** Windows · Node.js `v22.17.0` · npm `10.9.2` · Python `3.13.7` (`winget.exe` available; **Python 3.11 not installed**)

## Pass / Fail / Blocked Summary

| Check | Status | Actual Output |
| :--- | :--- | :--- |
| Python 3.11 check (`py -0p` + folder scan) | **BLOCKED** | `No installed Pythons found!`; only `Python313` exists on disk |
| `ai/.venv` existence | **BLOCKED** | Missing |
| `web/.env` existence | **PASS** | Exists (80 bytes, public URLs only) |
| `api/.env` & `ai/.env` existence | **BLOCKED** | Missing (templates `.env.example` ready; no secrets printed) |
| `manifest.csv` validation | **PASS** | `total: 40`, `by_category: {'clear': 10, 'blurry': 10, 'dark': 10, 'wrong_plate': 10}`, `by_source_type: {'real_pending': 40}` |
| `eval_vision.py` from different CWD (`$env:TEMP`) | **PASS (loader) / BLOCKED (real eval)** | Exit code `0`; printed `REAL DATASET EVALUATION: BLOCKED` (`images_found: 0`, `real_images_found: 0`, `missing_count: 40`) |
| `ai/tests/test_vision_trust_engine.py` | **PASS (9/9)** | All 9 deterministic engine tests passed on Python 3.13.7 |
| `ai/tests/test_ai_service.py` (`pytest`) | **BLOCKED** | Missing Python 3.11 venv (`fastapi`, `pydantic-settings`, `pytest`, `paddleocr`, `opencv-python-headless`, `sentence-transformers`) |
| `api` automated suite (`npm test`) | **PASS (17/17)** | 17 passed, 0 failed (`2.33s`) |
| `web` production build (`npm run build`) | **PASS** | Built `dist/index.html` (`36.61 kB`) + `dist/app.html` (`0.45 kB`) in `5.00s` |
| Live Gemini / Sarvam / Supabase Storage API calls | **BLOCKED** | Waiting for `api/.env` and `ai/.env` credentials |

## Exact Commands for Remaining Manual Actions

### 1. Install Python 3.11 & Create `ai/.venv`
```powershell
winget install Python.Python.3.11
cd c:\Users\sahil\Downloads\paytm\paytm-saathi-claims\ai
py -3.11 -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
pytest
```

### 2. Configure Private `.env` Files & Seed Demo Passwords
```powershell
# Generate two separate random secrets:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Copy templates and fill in DATABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET, INTERNAL_API_KEY, GEMINI_API_KEY, SARVAM_API_KEY
copy paytm-saathi-claims\api\.env.example paytm-saathi-claims\api\.env
copy paytm-saathi-claims\ai\.env.example paytm-saathi-claims\ai\.env

# Set bcrypt passwords for the 3 seeded Supabase demo accounts:
cd c:\Users\sahil\Downloads\paytm\paytm-saathi-claims\api
npm run seed:passwords
```

### 3. Add Real 40-Photo Dataset & Run Evaluation
Place 10 images in each folder under `paytm-saathi-claims\ai\datasets\vision_eval\`:
- `clear\clear_01.jpg` .. `clear_10.jpg` (matching `expected_vehicle_number`)
- `blurry\blurry_01.jpg` .. `blurry_10.jpg` (out-of-focus / motion blur)
- `dark\dark_01.jpg` .. `dark_10.jpg` (low-light / underexposed)
- `wrong_plate\wrong_01.jpg` .. `wrong_10.jpg` (clear plate different from claim plate)

Update `source_type` to `real` in `manifest.csv`, then run:
```powershell
cd c:\Users\sahil\Downloads\paytm\paytm-saathi-claims
ai\.venv\Scripts\python.exe ai\scripts\eval_vision.py
```
