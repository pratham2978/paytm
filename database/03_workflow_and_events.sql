-- Paytm Saathi Claims - Phase 1
-- File: 03_workflow_and_events.sql
-- Purpose: Enforce allowed claim status transitions and automatically record claim_events.

create or replace function public.is_valid_claim_transition(
    p_from public.claim_status,
    p_to public.claim_status
)
returns boolean
language sql
immutable
as $$
    select case p_from
        when 'SUBMITTED' then p_to in ('DOCUMENT_PENDING', 'SURVEY', 'CLOSED')
        when 'DOCUMENT_PENDING' then p_to in ('SURVEY', 'VERIFICATION', 'HUMAN_REVIEW', 'CLOSED')
        when 'SURVEY' then p_to in ('DOCUMENT_PENDING', 'VERIFICATION', 'HUMAN_REVIEW', 'CLOSED')
        when 'VERIFICATION' then p_to in ('DOCUMENT_PENDING', 'SURVEY', 'HUMAN_REVIEW', 'UNDER_REVIEW', 'CLOSED')
        when 'HUMAN_REVIEW' then p_to in ('DOCUMENT_PENDING', 'VERIFICATION', 'UNDER_REVIEW', 'CLOSED')
        when 'UNDER_REVIEW' then p_to in ('DOCUMENT_PENDING', 'HUMAN_REVIEW', 'CLOSED')
        when 'CLOSED' then false
        else false
    end;
$$;

create or replace function public.enforce_claim_transition()
returns trigger
language plpgsql
as $$
begin
    if new.status is distinct from old.status then
        if not public.is_valid_claim_transition(old.status, new.status) then
            raise exception 'Invalid claim status transition: % -> % (claim %)',
                old.status, new.status, old.claim_number
                using errcode = '22023';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_claims_enforce_transition on public.claims;
create trigger trg_claims_enforce_transition
    before update of status on public.claims
    for each row execute function public.enforce_claim_transition();

create or replace function public.log_claim_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if tg_op = 'INSERT' then
        insert into public.claim_events (
            claim_id,
            actor_id,
            event_type,
            from_status,
            to_status,
            note,
            payload
        ) values (
            new.id,
            public.current_app_user_id(),
            'CLAIM_CREATED',
            null,
            new.status,
            'Claim created',
            jsonb_build_object(
                'claim_number', new.claim_number,
                'policy_number', new.policy_number,
                'vehicle_number', new.vehicle_number
            )
        );
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
        insert into public.claim_events (
            claim_id,
            actor_id,
            event_type,
            from_status,
            to_status,
            note,
            payload
        ) values (
            new.id,
            public.current_app_user_id(),
            'STATUS_CHANGED',
            old.status,
            new.status,
            format('Status transitioned from %s to %s', old.status, new.status),
            jsonb_build_object(
                'claim_number', new.claim_number,
                'assigned_agent_id', new.assigned_agent_id
            )
        );
    end if;

    return new;
end;
$$;

drop trigger if exists trg_claims_log_event on public.claims;
create trigger trg_claims_log_event
    after insert or update of status on public.claims
    for each row execute function public.log_claim_event();
