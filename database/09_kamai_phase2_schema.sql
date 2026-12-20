-- Saathi Kamai — Phase 2: Financial Protection Schema
-- Extends Phase 1 (08_saathi_kamai_schema.sql) with RLS enabled on all tables.

create table if not exists public.savings_buffers (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null unique references public.riders(id) on delete cascade,
    balance numeric(12,2) not null default 0,
    currency text not null default 'INR',
    updated_at timestamptz default now()
);

create table if not exists public.buffer_transactions (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    amount numeric(12,2) not null,
    transaction_type text not null check (transaction_type in ('CREDIT', 'DEBIT')),
    reference_id uuid,
    description text,
    created_at timestamptz default now()
);

create unique index if not exists idx_buffer_tx_unique_ref
    on public.buffer_transactions(rider_id, reference_id)
    where reference_id is not null;

create table if not exists public.income_shocks (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    current_income numeric(12,2),
    p50_income numeric(12,2),
    threshold_income numeric(12,2),
    severity text,
    status text not null default 'REQUIRES_REVIEW',
    detected_at timestamptz default now()
);

create table if not exists public.insurance_assessments (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    shock_id uuid references public.income_shocks(id) on delete set null,
    eligibility_status text not null,
    checks jsonb not null,
    human_review_status text default 'PENDING',
    created_at timestamptz default now()
);

create table if not exists public.float_assessments (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    p10_weekly_income numeric(12,2),
    requested_amount numeric(12,2),
    suggested_limit numeric(12,2),
    repayment_rate numeric(5,4),
    status text not null,
    created_at timestamptz default now()
);

create table if not exists public.benefit_matches (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    scheme_id text not null,
    eligibility_status text not null,
    evidence jsonb not null,
    source_url text,
    last_verified_at timestamptz,
    created_at timestamptz default now()
);

create table if not exists public.decision_receipts (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    decision_type text not null,
    status text not null,
    reason text not null,
    inputs jsonb not null,
    rules_version text not null,
    receipt_hash text,
    created_at timestamptz default now()
);

alter table public.savings_buffers enable row level security;
alter table public.buffer_transactions enable row level security;
alter table public.income_shocks enable row level security;
alter table public.insurance_assessments enable row level security;
alter table public.float_assessments enable row level security;
alter table public.benefit_matches enable row level security;
alter table public.decision_receipts enable row level security;

drop policy if exists "rider_own_savings_buffer" on public.savings_buffers;
create policy "rider_own_savings_buffer" on public.savings_buffers
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_buffer_tx" on public.buffer_transactions;
create policy "rider_own_buffer_tx" on public.buffer_transactions
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_income_shocks" on public.income_shocks;
create policy "rider_own_income_shocks" on public.income_shocks
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_insurance_assessments" on public.insurance_assessments;
create policy "rider_own_insurance_assessments" on public.insurance_assessments
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_float_assessments" on public.float_assessments;
create policy "rider_own_float_assessments" on public.float_assessments
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_benefit_matches" on public.benefit_matches;
create policy "rider_own_benefit_matches" on public.benefit_matches
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_decision_receipts" on public.decision_receipts;
create policy "rider_own_decision_receipts" on public.decision_receipts
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);
