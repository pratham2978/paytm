-- Saathi Kamai — Phase 5: Real-World Pilot & Partner Validation Schema

create table if not exists public.pilot_partners (
    id uuid primary key default gen_random_uuid(),
    business_name text not null,
    category text not null check (category in ('RENTAL', 'GARAGE')),
    contact_phone text,
    address text not null,
    latitude double precision,
    longitude double precision,
    verification_status text not null default 'PENDING_VERIFICATION'
        check (verification_status in ('PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED')),
    availability_status text not null default 'UNAVAILABLE'
        check (availability_status in ('AVAILABLE', 'UNAVAILABLE')),
    verified_at timestamptz,
    created_at timestamptz default now()
);

create table if not exists public.pilot_enrollments (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null unique references public.riders(id) on delete cascade,
    consent_given boolean not null default false,
    consent_version text not null default 'pilot-v1',
    enrolled_at timestamptz default now(),
    withdrawn_at timestamptz,
    status text not null default 'ACTIVE' check (status in ('ACTIVE', 'WITHDRAWN'))
);

create table if not exists public.pilot_feedback (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    category text not null,
    rating integer not null check (rating between 1 and 5),
    feedback text,
    created_at timestamptz default now()
);

create table if not exists public.pilot_outcomes (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    downtime_case_id uuid references public.downtime_cases(id) on delete set null,
    reported_at timestamptz,
    partner_found_at timestamptz,
    service_started_at timestamptz,
    returned_to_work_at timestamptz,
    estimated_income_lost numeric(12,2),
    actual_service_cost numeric(12,2),
    created_at timestamptz default now()
);

alter table public.pilot_partners enable row level security;
alter table public.pilot_enrollments enable row level security;
alter table public.pilot_feedback enable row level security;
alter table public.pilot_outcomes enable row level security;

drop policy if exists "pilot_partners_read_verified" on public.pilot_partners;
create policy "pilot_partners_read_verified" on public.pilot_partners
    for select using (
        verification_status = 'VERIFIED'
        or current_setting('app.user_role', true) in ('agent', 'admin')
    );

drop policy if exists "rider_own_pilot_enrollment" on public.pilot_enrollments;
create policy "rider_own_pilot_enrollment" on public.pilot_enrollments
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_pilot_feedback" on public.pilot_feedback;
create policy "rider_own_pilot_feedback" on public.pilot_feedback
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_pilot_outcomes" on public.pilot_outcomes;
create policy "rider_own_pilot_outcomes" on public.pilot_outcomes
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);
