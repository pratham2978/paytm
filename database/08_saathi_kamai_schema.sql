-- Saathi Kamai — Phase 1: Income Intelligence Schema
-- Integrates cleanly with existing public.app_users(id) & RLS context (app.user_id).

create extension if not exists pgcrypto;

create table if not exists public.riders (
    id uuid primary key references public.app_users(id) on delete cascade,
    full_name text not null,
    phone text,
    preferred_language text default 'en',
    consent_given boolean default false,
    consent_at timestamptz,
    created_at timestamptz default now()
);

create table if not exists public.income_sources (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    platform_name text not null,
    is_active boolean default true,
    created_at timestamptz default now()
);

create table if not exists public.payout_uploads (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    income_source_id uuid references public.income_sources(id),
    storage_path text not null,
    file_hash text not null,
    perceptual_hash text,
    status text default 'uploaded' check (status in (
        'uploaded', 'processing', 'extracted', 'needs_review', 'verified', 'rejected', 'failed'
    )),
    uploaded_at timestamptz default now(),
    unique (rider_id, file_hash)
);

create table if not exists public.payout_records (
    id uuid primary key default gen_random_uuid(),
    upload_id uuid not null references public.payout_uploads(id) on delete cascade,
    rider_id uuid not null references public.riders(id) on delete cascade,
    platform_name text not null,
    payout_reference text,
    payout_date date,
    gross_amount numeric(12,2),
    deductions numeric(12,2),
    net_amount numeric(12,2) not null check (net_amount >= 0),
    currency text default 'INR',
    extraction_confidence numeric(4,3),
    status text default 'extracted' check (status in (
        'extracted', 'needs_review', 'verified', 'rejected'
    )),
    created_at timestamptz default now()
);

create table if not exists public.upi_transactions (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    transaction_reference text,
    amount numeric(12,2) not null,
    transaction_date timestamptz not null,
    sender_description text,
    created_at timestamptz default now()
);

create table if not exists public.verification_logs (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    payout_record_id uuid references public.payout_records(id) on delete set null,
    upi_transaction_id uuid references public.upi_transactions(id) on delete set null,
    verification_status text not null check (verification_status in (
        'matched', 'mismatch', 'duplicate', 'manual_review', 'rejected'
    )),
    reason text,
    reviewed_by uuid,
    created_at timestamptz default now()
);

create table if not exists public.weekly_income (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    week_start date not null,
    week_end date not null,
    verified_income numeric(12,2) default 0,
    unverified_income numeric(12,2) default 0,
    active_days integer,
    verified_payout_count integer default 0,
    updated_at timestamptz default now(),
    unique (rider_id, week_start),
    check (week_end >= week_start),
    check (active_days is null or active_days between 0 and 7)
);

create table if not exists public.income_forecasts (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    forecast_week date not null,
    p10 numeric(12,2),
    p50 numeric(12,2),
    p90 numeric(12,2),
    model_version text,
    generated_at timestamptz default now(),
    check (
        p10 is null or p50 is null or p90 is null
        or (p10 <= p50 and p50 <= p90)
    )
);

create index if not exists idx_payout_rider on public.payout_records(rider_id);
create index if not exists idx_weekly_income_rider on public.weekly_income(rider_id, week_start);
create index if not exists idx_upi_rider_date on public.upi_transactions(rider_id, transaction_date);

alter table public.riders enable row level security;
alter table public.income_sources enable row level security;
alter table public.payout_uploads enable row level security;
alter table public.payout_records enable row level security;
alter table public.upi_transactions enable row level security;
alter table public.verification_logs enable row level security;
alter table public.weekly_income enable row level security;
alter table public.income_forecasts enable row level security;

drop policy if exists "rider_own_profile" on public.riders;
create policy "rider_own_profile" on public.riders
    for all using (id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_sources" on public.income_sources;
create policy "rider_own_sources" on public.income_sources
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_uploads" on public.payout_uploads;
create policy "rider_own_uploads" on public.payout_uploads
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_payouts" on public.payout_records;
create policy "rider_own_payouts" on public.payout_records
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_upi" on public.upi_transactions;
create policy "rider_own_upi" on public.upi_transactions
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_verifications" on public.verification_logs;
create policy "rider_own_verifications" on public.verification_logs
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_weekly_income" on public.weekly_income;
create policy "rider_own_weekly_income" on public.weekly_income
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_forecasts" on public.income_forecasts;
create policy "rider_own_forecasts" on public.income_forecasts
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);
