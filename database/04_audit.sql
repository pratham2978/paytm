-- Paytm Saathi Claims - Phase 1
-- File: 04_audit.sql
-- Purpose: SHA-256 tamper-evident audit hash chain, row protection, and claim audit triggers.
-- Note: Tamper-evident against normal application/SQL users; a database superuser can bypass triggers.

-- Initialize singleton genesis chain state
insert into public.audit_chain_state (id, last_sequence, last_hash)
values (1, 0, repeat('0', 64))
on conflict (id) do nothing;

create or replace function public.append_audit_log(
    p_action text,
    p_entity_type text,
    p_entity_id uuid default null,
    p_claim_id uuid default null,
    p_payload jsonb default '{}'::jsonb,
    p_actor_id uuid default null,
    p_actor_role text default null
)
returns public.audit_logs
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_prev_seq bigint;
    v_prev_hash text;
    v_next_seq bigint;
    v_actor_id uuid;
    v_actor_role text;
    v_created_at timestamptz := now();
    v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
    v_record_hash text;
    v_row public.audit_logs;
begin
    -- Serialize audit chain appends within the transaction
    perform pg_advisory_xact_lock(742109385);

    select last_sequence, last_hash
      into v_prev_seq, v_prev_hash
      from public.audit_chain_state
     where id = 1
       for update;

    if v_prev_hash is null then
        insert into public.audit_chain_state (id, last_sequence, last_hash)
        values (1, 0, repeat('0', 64))
        on conflict (id) do nothing;

        v_prev_seq := 0;
        v_prev_hash := repeat('0', 64);
    end if;

    v_next_seq := v_prev_seq + 1;
    v_actor_id := coalesce(p_actor_id, public.current_app_user_id());
    v_actor_role := coalesce(p_actor_role, public.current_app_user_role(), 'system');

    v_record_hash := encode(
        digest(
            concat_ws(
                '|',
                v_next_seq::text,
                v_prev_hash,
                coalesce(v_actor_id::text, ''),
                v_actor_role,
                p_action,
                p_entity_type,
                coalesce(p_entity_id::text, ''),
                coalesce(p_claim_id::text, ''),
                v_payload::text,
                to_char(v_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
            ),
            'sha256'
        ),
        'hex'
    );

    insert into public.audit_logs (
        sequence_no,
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        claim_id,
        payload,
        prev_hash,
        record_hash,
        created_at
    ) values (
        v_next_seq,
        v_actor_id,
        v_actor_role,
        p_action,
        p_entity_type,
        p_entity_id,
        p_claim_id,
        v_payload,
        v_prev_hash,
        v_record_hash,
        v_created_at
    )
    returning * into v_row;

    update public.audit_chain_state
       set last_sequence = v_next_seq,
           last_hash = v_record_hash,
           updated_at = v_created_at
     where id = 1;

    return v_row;
end;
$$;

-- Prevent updates or deletes on audit_logs
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
    raise exception 'audit_logs is append-only; % is not allowed', tg_op
        using errcode = '42501';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
    before update or delete on public.audit_logs
    for each row execute function public.prevent_audit_mutation();

-- Automatic audit logging for claims
create or replace function public.audit_claim_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
    if tg_op = 'INSERT' then
        perform public.append_audit_log(
            'CLAIM_CREATED',
            'claims',
            new.id,
            new.id,
            jsonb_build_object(
                'claim_number', new.claim_number,
                'status', new.status,
                'customer_id', new.customer_id
            )
        );
    elsif tg_op = 'UPDATE' then
        perform public.append_audit_log(
            case
                when new.status is distinct from old.status then 'CLAIM_STATUS_UPDATED'
                when new.assigned_agent_id is distinct from old.assigned_agent_id then 'CLAIM_AGENT_ASSIGNED'
                else 'CLAIM_UPDATED'
            end,
            'claims',
            new.id,
            new.id,
            jsonb_build_object(
                'claim_number', new.claim_number,
                'old_status', old.status,
                'new_status', new.status,
                'old_agent_id', old.assigned_agent_id,
                'new_agent_id', new.assigned_agent_id
            )
        );
    end if;
    return new;
end;
$$;

drop trigger if exists trg_claims_audit on public.claims;
create trigger trg_claims_audit
    after insert or update on public.claims
    for each row execute function public.audit_claim_change();

-- Verify full audit hash chain integrity
create or replace function public.verify_audit_chain()
returns table (
    is_valid boolean,
    checked_count bigint,
    broken_at_id uuid,
    message text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
    v_rec public.audit_logs%rowtype;
    v_expected_prev text := repeat('0', 64);
    v_computed_hash text;
    v_count bigint := 0;
begin
    for v_rec in
        select * from public.audit_logs order by sequence_no asc
    loop
        v_count := v_count + 1;

        if v_rec.prev_hash <> v_expected_prev then
            return query select false, v_count, v_rec.id,
                format('Chain link broken at sequence %s: prev_hash mismatch', v_rec.sequence_no);
            return;
        end if;

        v_computed_hash := encode(
            digest(
                concat_ws(
                    '|',
                    v_rec.sequence_no::text,
                    v_rec.prev_hash,
                    coalesce(v_rec.actor_id::text, ''),
                    coalesce(v_rec.actor_role, 'system'),
                    v_rec.action,
                    v_rec.entity_type,
                    coalesce(v_rec.entity_id::text, ''),
                    coalesce(v_rec.claim_id::text, ''),
                    coalesce(v_rec.payload, '{}'::jsonb)::text,
                    to_char(v_rec.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
                ),
                'sha256'
            ),
            'hex'
        );

        if v_rec.record_hash <> v_computed_hash then
            return query select false, v_count, v_rec.id,
                format('Hash mismatch at sequence %s', v_rec.sequence_no);
            return;
        end if;

        v_expected_prev := v_rec.record_hash;
    end loop;

    return query select true, v_count, null::uuid, 'Audit hash chain is valid';
end;
$$;
