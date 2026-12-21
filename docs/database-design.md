# Paytm Saathi Claims — Database Design

## Core Architecture

- **Database**: PostgreSQL on Supabase
- **Extensions**: `pgcrypto`, `pgvector`
- **Embeddings**: 384-dimensional vectors (`intfloat/multilingual-e5-small`) indexed with HNSW cosine distance
- **Storage**: Private Supabase Storage bucket `claim-files` (max 10 MB; JPEG, PNG, WebP, PDF)
- **Auditability**: Append-only `audit_logs` linked via SHA-256 hash chain serialized by `pg_advisory_xact_lock` and `audit_chain_state`

## Tables (13)

| Table | Purpose |
| :--- | :--- |
| `app_users` | Customer, agent, and admin accounts |
| `claims` | Insurance claim records and lifecycle state |
| `claim_documents` | Uploaded document/photo metadata and private storage paths |
| `document_checks` | OCR, image quality, and license plate verification results |
| `policy_documents` | Insurance policy master records |
| `policy_chunks` | Policy clauses and 384-dimensional embeddings for RAG |
| `chat_sessions` | Customer conversation sessions |
| `chat_messages` | Messages inside each conversation session |
| `claim_events` | Automatic lifecycle history |
| `human_reviews` | Human agent review decisions |
| `audit_chain_state` | Singleton storing latest audit sequence and hash |
| `audit_logs` | Tamper-evident hash-chained activity logs |
| `ai_runs` | AI execution telemetry |

## Relationships

```text
app_users
├── claims
│   ├── claim_documents
│   │   └── document_checks
│   ├── claim_events
│   ├── human_reviews
│   └── chat_sessions
│       └── chat_messages
└── audit_logs

policy_documents
└── policy_chunks

audit_chain_state
└── audit_logs
```

## Claim State Machine

- `SUBMITTED` → `DOCUMENT_PENDING`, `SURVEY`, `CLOSED`
- `DOCUMENT_PENDING` → `SURVEY`, `VERIFICATION`, `HUMAN_REVIEW`, `CLOSED`
- `SURVEY` → `DOCUMENT_PENDING`, `VERIFICATION`, `HUMAN_REVIEW`, `CLOSED`
- `VERIFICATION` → `DOCUMENT_PENDING`, `SURVEY`, `HUMAN_REVIEW`, `UNDER_REVIEW`, `CLOSED`
- `HUMAN_REVIEW` → `DOCUMENT_PENDING`, `VERIFICATION`, `UNDER_REVIEW`, `CLOSED`
- `UNDER_REVIEW` → `DOCUMENT_PENDING`, `HUMAN_REVIEW`, `CLOSED`
- `CLOSED` → *(terminal)*
