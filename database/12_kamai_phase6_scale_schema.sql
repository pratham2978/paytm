-- Saathi Kamai — Phase 6: Scale, Automation & Multi-City Expansion Schema

alter table public.mobility_partners add column if not exists city text default 'Kalyan-Dombivli';
alter table public.pilot_partners add column if not exists city text default 'Kalyan-Dombivli';

create table if not exists public.rollout_cities (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    name text not null,
    state text not null,
    stage integer not null default 1,
    active boolean default true,
    created_at timestamptz default now()
);

create table if not exists public.automation_events (
    id uuid primary key default gen_random_uuid(),
    idempotency_key text unique,
    trigger_type text not null,
    action_taken text not null,
    city text,
    payload jsonb default '{}'::jsonb,
    created_at timestamptz default now()
);

alter table public.rollout_cities enable row level security;
alter table public.automation_events enable row level security;

drop policy if exists "public_read_cities" on public.rollout_cities;
create policy "public_read_cities" on public.rollout_cities
    for select using (true);

drop policy if exists "ops_read_automation_events" on public.automation_events;
create policy "ops_read_automation_events" on public.automation_events
    for select using (current_setting('app.user_role', true) in ('agent', 'admin'));

insert into public.rollout_cities (code, name, state, stage, active)
values
    ('KYN', 'Kalyan-Dombivli', 'Maharashtra', 1, true),
    ('THN', 'Thane', 'Maharashtra', 2, true),
    ('PUN', 'Pune', 'Maharashtra', 3, false)
on conflict (code) do nothing;
