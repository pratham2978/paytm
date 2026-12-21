-- Paytm Saathi Claims - Phase 1
-- File: 01_schema.sql
-- Purpose: Create all 13 core tables, constraints, indexes, updated_at triggers,
--          RLS activation, and the private Supabase Storage bucket.

-- Utility trigger function to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

-- 1. app_users: Customer, agent, and admin accounts
create table if not exists public.app_users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    full_name text not null,
    phone text,
    password_hash text,
    role public.user_role not null default 'customer',
    preferred_language text not null default 'en' check (preferred_language in ('en', 'hi', 'mr')),
    is_active boolean not null default true,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2. claims: Insurance claim records
create table if not exists public.claims (
    id uuid primary key default gen_random_uuid(),
    claim_number text not null unique,
    customer_id uuid not null references public.app_users(id) on delete restrict,
    assigned_agent_id uuid references public.app_users(id) on delete set null,
    policy_number text not null,
    vehicle_number text not null,
    vehicle_make text,
    vehicle_model text,
    incident_date date,
    incident_location text,
    incident_summary text,
    estimated_amount numeric(12, 2) check (estimated_amount is null or estimated_amount >= 0),
    approved_amount numeric(12, 2) check (approved_amount is null or approved_amount >= 0),
    status public.claim_status not null default 'SUBMITTED',
    priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 3. claim_documents: Uploaded document and photo metadata
create table if not exists public.claim_documents (
    id uuid primary key default gen_random_uuid(),
    claim_id uuid not null references public.claims(id) on delete cascade,
    uploaded_by uuid not null references public.app_users(id) on delete restrict,
    doc_type public.document_type not null default 'other',
    original_filename text not null,
    mime_type text not null,
    file_size_bytes bigint not null check (file_size_bytes > 0),
    storage_bucket text not null default 'claim-files',
    storage_path text not null unique,
    sha256_checksum text,
    verification_status public.verification_status not null default 'PENDING',
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 4. document_checks: OCR, image quality, and plate verification results
create table if not exists public.document_checks (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.claim_documents(id) on delete cascade,
    check_type text not null check (check_type in ('blur', 'brightness', 'ocr', 'plate_match', 'tamper', 'completeness')),
    status public.verification_status not null default 'PENDING',
    confidence numeric(5, 4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
    detected_plate text,
    extracted_text text,
    details jsonb not null default '{}'::jsonb,
    checked_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);

-- 5. policy_documents: Insurance policy master documents for RAG
create table if not exists public.policy_documents (
    id uuid primary key default gen_random_uuid(),
    policy_code text not null unique,
    title text not null,
    insurer_name text not null default 'Paytm Saathi Demo Insurer',
    version text not null default '1.0',
    language text not null default 'en' check (language in ('en', 'hi', 'mr')),
    storage_path text,
    is_active boolean not null default true,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 6. policy_chunks: Policy clauses and 384-dimensional vector embeddings
create table if not exists public.policy_chunks (
    id uuid primary key default gen_random_uuid(),
    policy_document_id uuid not null references public.policy_documents(id) on delete cascade,
    chunk_index integer not null check (chunk_index >= 0),
    section_title text,
    clause_ref text,
    content text not null,
    token_count integer check (token_count is null or token_count >= 0),
    embedding vector(384),
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    unique (policy_document_id, chunk_index)
);

-- 7. chat_sessions: Customer conversation sessions
create table if not exists public.chat_sessions (
    id uuid primary key default gen_random_uuid(),
    claim_id uuid references public.claims(id) on delete set null,
    customer_id uuid not null references public.app_users(id) on delete cascade,
    channel text not null default 'web' check (channel in ('web', 'voice', 'whatsapp')),
    language text not null default 'en' check (language in ('en', 'hi', 'mr')),
    is_active boolean not null default true,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 8. chat_messages: Individual messages inside a chat session
create table if not exists public.chat_messages (
    id uuid primary key default gen_random_uuid(),
    session_id uuid not null references public.chat_sessions(id) on delete cascade,
    sender public.chat_sender not null,
    sender_user_id uuid references public.app_users(id) on delete set null,
    message_text text not null,
    language text not null default 'en' check (language in ('en', 'hi', 'mr')),
    citations jsonb not null default '[]'::jsonb,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- 9. claim_events: Immutable claim lifecycle history
create table if not exists public.claim_events (
    id uuid primary key default gen_random_uuid(),
    claim_id uuid not null references public.claims(id) on delete cascade,
    actor_id uuid references public.app_users(id) on delete set null,
    event_type text not null,
    from_status public.claim_status,
    to_status public.claim_status,
    note text,
    payload jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- 10. human_reviews: Human agent review decisions
create table if not exists public.human_reviews (
    id uuid primary key default gen_random_uuid(),
    claim_id uuid not null references public.claims(id) on delete cascade,
    reviewer_id uuid not null references public.app_users(id) on delete restrict,
    decision public.review_decision not null,
    rationale text not null,
    override_ai_flag boolean not null default false,
    recommended_amount numeric(12, 2) check (recommended_amount is null or recommended_amount >= 0),
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- 11. audit_chain_state: Singleton holding the latest audit hash
create table if not exists public.audit_chain_state (
    id smallint primary key check (id = 1),
    last_sequence bigint not null default 0,
    last_hash text not null,
    updated_at timestamptz not null default now()
);

-- 12. audit_logs: Tamper-evident hash-chained activity logs
create table if not exists public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    sequence_no bigint not null unique,
    actor_id uuid references public.app_users(id) on delete set null,
    actor_role text,
    action text not null,
    entity_type text not null,
    entity_id uuid,
    claim_id uuid references public.claims(id) on delete set null,
    payload jsonb not null default '{}'::jsonb,
    prev_hash text not null,
    record_hash text not null unique,
    created_at timestamptz not null default now()
);

-- 13. ai_runs: AI execution telemetry and audit trail
create table if not exists public.ai_runs (
    id uuid primary key default gen_random_uuid(),
    claim_id uuid references public.claims(id) on delete set null,
    session_id uuid references public.chat_sessions(id) on delete set null,
    task_type text not null check (task_type in ('chat', 'rag', 'ocr', 'vision_quality', 'plate_verify', 'stt', 'tts', 'triage')),
    model_name text not null,
    prompt_version text,
    input_tokens integer check (input_tokens is null or input_tokens >= 0),
    output_tokens integer check (output_tokens is null or output_tokens >= 0),
    latency_ms integer not null check (latency_ms >= 0),
    status text not null default 'ok' check (status in ('ok', 'error', 'timeout', 'fallback')),
    error_message text,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_app_users_role on public.app_users(role);
create index if not exists idx_claims_customer_id on public.claims(customer_id);
create index if not exists idx_claims_assigned_agent_id on public.claims(assigned_agent_id);
create index if not exists idx_claims_status on public.claims(status);
create index if not exists idx_claims_vehicle_number on public.claims(vehicle_number);
create index if not exists idx_claim_documents_claim_id on public.claim_documents(claim_id);
create index if not exists idx_document_checks_document_id on public.document_checks(document_id);
create index if not exists idx_policy_chunks_policy_doc_id on public.policy_chunks(policy_document_id);
create index if not exists idx_policy_chunks_embedding_hnsw on public.policy_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists idx_chat_sessions_customer_id on public.chat_sessions(customer_id);
create index if not exists idx_chat_sessions_claim_id on public.chat_sessions(claim_id);
create index if not exists idx_chat_messages_session_id on public.chat_messages(session_id, created_at);
create index if not exists idx_claim_events_claim_id on public.claim_events(claim_id, created_at);
create index if not exists idx_human_reviews_claim_id on public.human_reviews(claim_id);
create index if not exists idx_audit_logs_claim_id on public.audit_logs(claim_id);
create index if not exists idx_audit_logs_sequence_no on public.audit_logs(sequence_no desc);
create index if not exists idx_ai_runs_claim_id on public.ai_runs(claim_id);
create index if not exists idx_ai_runs_created_at on public.ai_runs(created_at desc);

-- Updated-at triggers
drop trigger if exists trg_app_users_updated_at on public.app_users;
create trigger trg_app_users_updated_at
    before update on public.app_users
    for each row execute function public.set_updated_at();

drop trigger if exists trg_claims_updated_at on public.claims;
create trigger trg_claims_updated_at
    before update on public.claims
    for each row execute function public.set_updated_at();

drop trigger if exists trg_claim_documents_updated_at on public.claim_documents;
create trigger trg_claim_documents_updated_at
    before update on public.claim_documents
    for each row execute function public.set_updated_at();

drop trigger if exists trg_policy_documents_updated_at on public.policy_documents;
create trigger trg_policy_documents_updated_at
    before update on public.policy_documents
    for each row execute function public.set_updated_at();

drop trigger if exists trg_chat_sessions_updated_at on public.chat_sessions;
create trigger trg_chat_sessions_updated_at
    before update on public.chat_sessions
    for each row execute function public.set_updated_at();

-- Enable Row Level Security on all 13 tables
alter table public.app_users enable row level security;
alter table public.claims enable row level security;
alter table public.claim_documents enable row level security;
alter table public.document_checks enable row level security;
alter table public.policy_documents enable row level security;
alter table public.policy_chunks enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.claim_events enable row level security;
alter table public.human_reviews enable row level security;
alter table public.audit_chain_state enable row level security;
alter table public.audit_logs enable row level security;
alter table public.ai_runs enable row level security;

-- Private Supabase Storage bucket for claim files and photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'claim-files',
    'claim-files',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
