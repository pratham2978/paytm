-- Saathi Kamai — Phase 3: Earning Continuity Network Schema & Demo Partners

create table if not exists public.mobility_partners (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    partner_type text not null check (partner_type in ('RENTAL', 'GARAGE')),
    phone text,
    latitude double precision not null,
    longitude double precision not null,
    address text,
    verified boolean default false,
    active boolean default true,
    is_demo boolean default true,
    created_at timestamptz default now()
);

create table if not exists public.partner_services (
    id uuid primary key default gen_random_uuid(),
    partner_id uuid not null references public.mobility_partners(id) on delete cascade,
    service_type text not null,
    vehicle_type text,
    price numeric(12,2) not null default 0,
    price_unit text default 'DAY',
    deposit numeric(12,2) default 0,
    estimated_duration_hours numeric(8,2) default 24,
    delivery_available boolean default false,
    active boolean default true
);

create table if not exists public.partner_inventory (
    id uuid primary key default gen_random_uuid(),
    partner_id uuid not null references public.mobility_partners(id) on delete cascade,
    service_id uuid references public.partner_services(id) on delete cascade,
    available_units integer not null default 0 check (available_units >= 0),
    availability_status text default 'AVAILABLE',
    last_updated_at timestamptz default now()
);

create table if not exists public.downtime_cases (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    vehicle_type text default 'TWO_WHEELER',
    issue_type text not null,
    description text,
    latitude double precision,
    longitude double precision,
    needs_temporary_vehicle boolean default false,
    status text default 'REPORTED',
    created_at timestamptz default now()
);

create table if not exists public.mobility_bookings (
    id uuid primary key default gen_random_uuid(),
    rider_id uuid not null references public.riders(id) on delete cascade,
    partner_id uuid not null references public.mobility_partners(id),
    service_id uuid references public.partner_services(id),
    downtime_case_id uuid references public.downtime_cases(id) on delete set null,
    booking_type text not null,
    start_date timestamptz default now(),
    estimated_cost numeric(12,2),
    final_cost numeric(12,2),
    status text default 'REQUESTED',
    created_at timestamptz default now()
);

create table if not exists public.mobility_payments (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null references public.mobility_bookings(id) on delete cascade,
    rider_id uuid not null references public.riders(id) on delete cascade,
    amount numeric(12,2) not null,
    payment_method text default 'UPI',
    payment_status text default 'SIMULATED',
    provider_reference text,
    created_at timestamptz default now()
);

create table if not exists public.recovery_events (
    id uuid primary key default gen_random_uuid(),
    downtime_case_id uuid not null references public.downtime_cases(id) on delete cascade,
    rider_id uuid not null references public.riders(id) on delete cascade,
    status text not null,
    notes text,
    updated_by text,
    created_at timestamptz default now()
);

alter table public.mobility_partners enable row level security;
alter table public.partner_services enable row level security;
alter table public.partner_inventory enable row level security;
alter table public.downtime_cases enable row level security;
alter table public.mobility_bookings enable row level security;
alter table public.mobility_payments enable row level security;
alter table public.recovery_events enable row level security;

drop policy if exists "public_read_partners" on public.mobility_partners;
create policy "public_read_partners" on public.mobility_partners
    for select using (true);

drop policy if exists "public_read_services" on public.partner_services;
create policy "public_read_services" on public.partner_services
    for select using (true);

drop policy if exists "public_read_inventory" on public.partner_inventory;
create policy "public_read_inventory" on public.partner_inventory
    for select using (true);

drop policy if exists "rider_own_downtime" on public.downtime_cases;
create policy "rider_own_downtime" on public.downtime_cases
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_bookings" on public.mobility_bookings;
create policy "rider_own_bookings" on public.mobility_bookings
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_payments" on public.mobility_payments;
create policy "rider_own_payments" on public.mobility_payments
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

drop policy if exists "rider_own_recovery" on public.recovery_events;
create policy "rider_own_recovery" on public.recovery_events
    for all using (rider_id = nullif(current_setting('app.user_id', true), '')::uuid)
    with check (rider_id = nullif(current_setting('app.user_id', true), '')::uuid);

-- Seed 4 synthetic demo partners if none exist yet
do $$
declare
    v_count integer;
    v_p1 uuid; v_s1 uuid;
    v_p2 uuid; v_s2 uuid;
    v_p3 uuid; v_s3 uuid;
    v_p4 uuid; v_s4 uuid;
begin
    select count(*) into v_count from public.mobility_partners;
    if v_count = 0 then
        insert into public.mobility_partners (name, partner_type, phone, latitude, longitude, address, verified, active, is_demo)
        values ('Demo EV Rentals (Kalyan)', 'RENTAL', '+919000000101', 19.2403, 73.1305, 'Station Road, Kalyan West (Synthetic Demo)', true, true, true)
        returning id into v_p1;
        insert into public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available)
        values (v_p1, 'RENTAL', 'ELECTRIC_SCOOTER', 250, 'DAY', 1000, 2, true)
        returning id into v_s1;
        insert into public.partner_inventory (partner_id, service_id, available_units, availability_status)
        values (v_p1, v_s1, 3, 'AVAILABLE');

        insert into public.mobility_partners (name, partner_type, phone, latitude, longitude, address, verified, active, is_demo)
        values ('Swift Rider Bikes (Thane)', 'RENTAL', '+919000000102', 19.2183, 72.9781, 'Pokhran Road, Thane (Synthetic Demo)', true, true, true)
        returning id into v_p2;
        insert into public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available)
        values (v_p2, 'RENTAL', 'PETROL_SCOOTER', 200, 'DAY', 800, 3, false)
        returning id into v_s2;
        insert into public.partner_inventory (partner_id, service_id, available_units, availability_status)
        values (v_p2, v_s2, 2, 'AVAILABLE');

        insert into public.mobility_partners (name, partner_type, phone, latitude, longitude, address, verified, active, is_demo)
        values ('Sahara Two-Wheeler Garage', 'GARAGE', '+919000000103', 19.2445, 73.1360, 'Shivaji Chowk, Kalyan (Synthetic Demo)', true, true, true)
        returning id into v_p3;
        insert into public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available)
        values (v_p3, 'REPAIR', 'PETROL_SCOOTER', 450, 'ESTIMATE', 0, 12, true)
        returning id into v_s3;
        insert into public.partner_inventory (partner_id, service_id, available_units, availability_status)
        values (v_p3, v_s3, 4, 'AVAILABLE');

        insert into public.mobility_partners (name, partner_type, phone, latitude, longitude, address, verified, active, is_demo)
        values ('VoltFix EV Care', 'GARAGE', '+919000000104', 19.2350, 73.1250, 'Dombivli East (Synthetic Demo)', true, true, true)
        returning id into v_p4;
        insert into public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available)
        values (v_p4, 'REPAIR', 'ELECTRIC_SCOOTER', 600, 'ESTIMATE', 0, 8, true)
        returning id into v_s4;
        insert into public.partner_inventory (partner_id, service_id, available_units, availability_status)
        values (v_p4, v_s4, 2, 'AVAILABLE');
    end if;
end $$;
