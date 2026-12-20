# Saathi Cybersecurity Implementation

## 1. Existing Production Security Features Reused

1. **Helmet Security Headers & Rate Limiting** (`api/src/middleware/security.middleware.js`, mounted in `api/src/app.js`)
   - Sets HTTP security headers including Content-Security-Policy.
   - Applies `apiLimiter` rate limiting across `/api`.
2. **JWT Authentication & Role Authorization** (`api/src/middleware/auth.js`)
   - `authenticate` validates Bearer JWTs before protected routes execute.
   - `requireRole` gates privileged routes (such as Admin audit inspection).
   - `securityLab.routes.js` reuses `authenticate` on all `/api/v1/security-centre/*` endpoints.
3. **SHA-256 Audit Hash Chaining** (`database/04_audit.sql`, `api/src/utils/audit.js`, `api/src/routes/audit.routes.js`)
   - `recordAuditLog` invokes `public.append_audit_log()` so each audit record includes the previous record's hash.
4. **Supabase Row Level Security (RLS)** (`database/02_security_rls.sql`, `database/08..12_*.sql`)
   - Enforces per-user data isolation at the PostgreSQL layer.
5. **Document Upload Controls** (`api/src/routes/documents.routes.js`)
   - Uses private Supabase storage (`STORAGE_BUCKET`) and server-side validation.

## 2. Newly Implemented Security Controls & Lab Engine

1. **Backend Lab Engine (`api/src/services/securityLabEngine.js`)**
   - `sha256Hex(text)`: Computes real 64-character hexadecimal SHA-256 digests using Node.js `crypto`.
   - `buildSampleHashChain(tamperIndex)`: Builds a 3-record SHA-256 hash chain and verifies every link (`prevHash` + `hash`), detecting tampering at the first broken index.
   - `escapeHtmlSafe(str)`: Escapes `&`, `<`, `>`, `"`, `'` to neutralize HTML/script injection in text contexts.
   - `detectPromptInjection(input)`: Pattern-based detector for common prompt-injection phrases (e.g., `ignore previous instructions`, `reveal system prompt`, `approve claim`). Marked as a heuristic/rule-based detector, not a trained ML classifier.
   - `validateSampleFile({ filename, mimeType, sizeBytes })`: Enforces allowed MIME types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), rejects dangerous extensions (`.exe`, `.sh`, `.bat`, `.js`, `.html`, `.svg`), and enforces a 10 MB size ceiling.
   - `runAttackSimulation(scenarioKey, customInput)`: Executes isolated, harmless simulations for 9 scenarios (`SQL_INJECTION`, `STORED_XSS`, `REFLECTED_XSS`, `DOM_XSS`, `CSRF`, `IDOR`, `DOS`, `DDOS`, `PROMPT_INJECTION`).
2. **Authenticated Lab API (`api/src/routes/securityLab.routes.js`, mounted in `api/src/app.js`)**
   - `GET /api/v1/security-centre/overview`
   - `POST /api/v1/security-centre/simulate`
   - `POST /api/v1/security-centre/hash`
   - `POST /api/v1/security-centre/hash-chain`
   - `POST /api/v1/security-centre/check-file`
   - `GET /api/v1/security-centre/events`

## 3. Frontend Cybersecurity Centre (`web/src/pages/SecurityCentre.jsx` & `web/src/components/securityData.js`)

- Mounted at `/app/security` in `web/src/main.jsx` and linked in the sidebar (`web/src/App.jsx`).
- **6 Interactive Tabs:**
  1. **Overview, CIA & RBAC**: Security score, module status table, CIA Triad (Confidentiality, Integrity, Availability), 4-role RBAC matrix (Rider, Admin, Partner, Support), AuthN vs AuthZ, and Zero Trust principles.
  2. **Attack Simulator (9)**: Interactive runner for all 9 attack scenarios with attack explanation, editable inert payload, system response, block status, responsible mechanism, and technical explanation.
  3. **SHA-256 & Hash Chain**: Live SHA-256 generator (avalanche effect), interactive 3-block hash chain with tamper button, and Hashing vs Encryption vs Digital Signatures comparison (explicitly noting no RSA/PKI is implemented).
  4. **AI & File Security**: Prompt injection tester, file validation tester, AI threat/anomaly classification view (`[SIMULATED]` events).
  5. **Security Event Logs**: Filterable event table (by attack type, severity, date) clearly tagged `[SIMULATED]`.
  6. **Judge Mode & Viva**: Structured module breakdown (what it is, how it works, impact, prevention, project demo, tech involved, limitations) + viva Q&A.
