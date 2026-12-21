# Saathi Cybersecurity Architecture

> This document strictly distinguishes between **Existing Production Controls**, **Newly Implemented Controls**, **Controlled Simulations**, and **Conceptual Demonstrations**.

## 1. System Security Layers

| Layer | Control / Mechanism | Status | Location |
| --- | --- | --- | --- |
| **Transport & Headers** | `helmet` CSP & security headers (`securityHeaders`) | **Existing Production Control** | `api/src/middleware/security.middleware.js` |
| **API Rate Limiting** | `express-rate-limit` (`apiLimiter`) on `/api` | **Existing Production Control** | `api/src/middleware/security.middleware.js` |
| **Authentication** | JWT verification (`authenticate`) & password hashing (`bcryptjs`) | **Existing Production Control** | `api/src/middleware/auth.js` |
| **Authorization (RBAC)** | Role enforcement (`requireRole`) | **Existing Production Control** | `api/src/middleware/auth.js` |
| **Input Validation** | Zod schema validation (`validate`) & Express 2 MB JSON limit | **Existing Production Control** | `api/src/middleware/validate.js`, `api/src/app.js` |
| **Database Isolation** | PostgreSQL Row Level Security (RLS) policies on rider/claim tables | **Existing Production Control** | `database/02_security_rls.sql`, `database/08..12_*.sql` |
| **Tamper-Evident Audit** | SHA-256 hash chaining via `append_audit_log()` + Admin inspection route | **Existing Production Control** | `database/04_audit.sql`, `api/src/utils/audit.js`, `api/src/routes/audit.routes.js` |
| **Private File Storage** | Supabase private Storage bucket + upload validation | **Existing Production Control** | `api/src/routes/documents.routes.js` |
| **Security Centre API** | Authenticated lab routes (`/api/v1/security-centre/*`) | **Newly Implemented Control** | `api/src/routes/securityLab.routes.js` |
| **Security Lab Engine** | Safe simulation & verification helpers (`securityLabEngine.js`) | **Newly Implemented Control / Controlled Simulation** | `api/src/services/securityLabEngine.js` |
| **Attack & Threat Lab** | 9 interactive attack simulations, `[SIMULATED]` event logs, Judge Mode | **Controlled Simulation** | `web/src/pages/SecurityCentre.jsx`, `web/src/components/securityData.js` |
| **4-Role RBAC & Zero Trust Matrix** | Interactive matrix showing Rider, Admin, Partner, Support & Zero Trust principles | **Conceptual Demonstration** (existing app enforces Customer/Agent/Admin) | `web/src/components/securityData.js` |

## 2. Trust Boundaries & Data Flow

1. **Browser (`React + Vite`) -> Express API (`api/src/app.js`)**
   - Unauthenticated requests to `/api/v1/security-centre/*` are rejected with HTTP `401` by `authenticate`.
   - Security Centre UI never renders untrusted HTML via `dangerouslySetInnerHTML`; XSS demos use `escapeHtmlSafe` and show escaped text.
   - No Supabase service role key or LLM API secrets are bundled into the frontend.
2. **Express API -> PostgreSQL / Supabase**
   - Parameterized queries and Supabase client bindings prevent SQL injection.
   - RLS policies enforce ownership at the database layer.
   - `append_audit_log()` links each audit row to the previous row's SHA-256 hash.
3. **Isolated Simulation Boundary**
   - Attack Simulator payloads (`SQL_INJECTION`, `STORED_XSS`, `REFLECTED_XSS`, `DOM_XSS`, `CSRF`, `IDOR`, `DOS`, `DDOS`, `PROMPT_INJECTION`) are evaluated strictly in-memory inside `securityLabEngine.js`.
   - No external hosts are targeted, no real flood traffic is generated, and no scripts are executed.

## 3. Cryptography Scope

- Saathi uses **SHA-256** cryptographic hashing (via Node `crypto.createHash('sha256')` and PostgreSQL `pgcrypto` `digest(..., 'sha256')`) for file deduplication, decision/audit integrity, and hash chaining.
- **No RSA or asymmetric public/private-key PKI** is implemented or claimed in the Security Centre.
