# Paytm Saathi Claims — Security

## Authentication

- JWT authentication is required for protected API routes.
- No public signup is provided.
- Demo users are seeded accounts (`customer@saathi.demo`, `agent@saathi.demo`, `admin@saathi.demo`).
- Agent-only operations require the `AGENT` or `ADMIN` role.

## Authorization

- Customers may access only their own claims, documents, and chat sessions.
- Agents may access assigned claims, operations, and human-review functions.
- The AI assistant cannot approve, reject, or close claims.
- Claim state transitions are validated by both the Node.js workflow module and PostgreSQL triggers.

## Internal AI Authentication

- Node.js authenticates requests to the Python AI engine using `X-Internal-Api-Key`.
- `INTERNAL_API_KEY` is stored only in backend environments.
- Internal authentication headers must never be exposed to the frontend.

## Database

- Supabase Row Level Security remains enabled on all 13 tables.
- Service-role credentials are backend-only.
- The SHA-256 audit hash chain is append-only and tamper-evident.
- Existing database transition protections must remain enabled.

## File Storage

- Claim files remain in the private `claim-files` bucket (`public=false`).
- Access uses authorized backend flows and short-lived (5-minute) signed URLs.
- Permanent private storage credentials are never exposed.

## API Protection

- Helmet security headers with CSP are enabled.
- Global API rate limiting (`300 / 15 min`) and auth rate limiting (`10 / 15 min`) are enabled.
- Error responses do not expose stack traces, tokens, or credentials.

## Deployment

- Secrets are stored in environment variables or a secrets manager (never committed to Git).
- Production uses HTTPS and restricts CORS to the actual frontend origin.
- The Python AI engine is not exposed publicly through Nginx.
