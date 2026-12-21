# Saathi Security Testing & Verification

## 1. Automated Test Coverage

### Security Centre Test Suite (`api/tests/security_centre.test.js`)
Verifies:
- **Authentication gate**: Unauthenticated `GET /api/v1/security-centre/overview` returns HTTP `401`.
- **Attack Simulator (`runAttackSimulation`)**: All 9 scenarios (`SQL_INJECTION`, `STORED_XSS`, `REFLECTED_XSS`, `DOM_XSS`, `CSRF`, `IDOR`, `DOS`, `DDOS`, `PROMPT_INJECTION`) return structured, blocked, harmless responses without executing external or script payloads.
- **Cryptography (`sha256Hex`)**: Produces deterministic 64-character lowercase hex digests and exhibits the avalanche effect when a single character changes.
- **Hash Chaining (`buildSampleHashChain`)**: Valid chain (`tamperIndex = null`) reports `valid: true, brokenAt: null`; tampered chain (`tamperIndex = 1`) reports `valid: false, brokenAt: 2`.
- **File Validation (`validateSampleFile`)**: Rejects `.exe` / unsupported MIME types and oversized files, while allowing valid `image/png` under 10 MB.

### Existing Test Suites
- **Node.js API tests**: `api/tests/api.test.js`, `protection.test.js`, `continuity.test.js`, `unified.test.js`, `pilot.test.js`, `scale.test.js`.
- **Python AI service tests**: `ai` pytest suite.
- **Frontend production build**: `web` `npm run build` (`vite build`).

## 2. Safety Guarantees During Testing

- Zero live network flooding or external targets (DoS/DDoS are simulated in-memory).
- Zero untrusted script execution in the DOM (XSS demos return escaped strings).
- Zero real rider PII used in security lab datasets or simulated event logs.
