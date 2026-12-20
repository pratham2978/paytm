# Security Viva Questions & Answers

## 1. Web Application Security
- **Q: How does Saathi prevent SQL Injection?**
  **A:** Database access uses parameterized queries and Supabase client bindings so user input is treated strictly as data, never executable SQL. The Attack Simulator demonstrates unsafe string concatenation vs parameterized execution.
- **Q: What is the difference between Stored, Reflected, and DOM-based XSS, and how do you prevent them?**
  **A:** Stored XSS persists in the database, Reflected XSS bounces off a request/response, and DOM XSS occurs in client-side JavaScript sinks. Saathi prevents them via React's default JSX escaping, `escapeHtmlSafe` in lab outputs, and Helmet Content-Security-Policy headers.
- **Q: How do you prevent IDOR?**
  **A:** Every protected endpoint derives identity from the verified JWT (`req.user.id`) rather than trusting client-supplied IDs, backed by PostgreSQL Row Level Security (RLS) policies.
- **Q: How does CSRF protection work?**
  **A:** State-changing endpoints rely on explicit `Authorization: Bearer <token>` headers (not auto-sent cookies), combined with `SameSite` cookie attributes and CSRF token checks in web forms.

## 2. Network Security
- **Q: How are DoS and DDoS handled in this project?**
  **A:** Express applies `express-rate-limit` (`apiLimiter`) per IP/window and a 2 MB JSON payload limit. The Security Centre simulates DoS/DDoS bursts in-memory to visualize 429 blocking without generating real attack traffic.

## 3. Cryptography & Data Integrity
- **Q: What is the difference between Hashing, Encryption, and Digital Signatures?**
  **A:** Hashing (SHA-256) is one-way for integrity verification; Encryption is two-way for confidentiality using keys; Digital Signatures bind identity and integrity using asymmetric keys. Saathi implements SHA-256 hashing and hash chaining (no RSA/PKI).
- **Q: How does Hash Chaining detect tampering?**
  **A:** Each record stores `hash = SHA256(previousHash + payload)`. Modifying any historical record changes its hash and invalidates every subsequent link, which `buildSampleHashChain` and `append_audit_log()` detect immediately.

## 4. Security Principles & AI Security
- **Q: What is the difference between Authentication and Authorization?**
  **A:** Authentication (`authenticate` JWT check) verifies *who* the user is; Authorization (`requireRole` + RLS) verifies *what* that user is permitted to access.
- **Q: How do you defend against Prompt Injection in Saathi?**
  **A:** System instructions are separated from user input, AI never holds authority to approve claims or loans, and `detectPromptInjection` flags override attempts. Note: the lab detector is rule-based, not a production ML classifier.
- **Q: How are uploaded files validated?**
  **A:** `validateSampleFile` and `documents.routes.js` verify MIME types, block executable extensions, enforce a 10 MB size limit, and store files in private Supabase Storage.
