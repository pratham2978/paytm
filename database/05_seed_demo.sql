-- Paytm Saathi Claims - Phase 1
-- File: 05_seed_demo.sql
-- Purpose: Insert fictional demo accounts, policy metadata, claim SAATHI-DEMO-001,
--          and an initial chat session. Idempotent for safe re-runs.

do $$
declare
    v_customer_id uuid;
    v_agent_id uuid;
    v_admin_id uuid;
    v_claim_id uuid;
    v_policy_id uuid;
    v_session_id uuid;
begin
    -- Demo Customer
    insert into public.app_users (email, full_name, phone, role, preferred_language)
    values ('customer@saathi.demo', 'Aarav Sharma (Demo)', '+919000000001', 'customer', 'hi')
    on conflict (email) do update
        set full_name = excluded.full_name
    returning id into v_customer_id;

    -- Demo Agent
    insert into public.app_users (email, full_name, phone, role, preferred_language)
    values ('agent@saathi.demo', 'Priya Verma (Demo Agent)', '+919000000002', 'agent', 'en')
    on conflict (email) do update
        set full_name = excluded.full_name
    returning id into v_agent_id;

    -- Demo Admin
    insert into public.app_users (email, full_name, phone, role, preferred_language)
    values ('admin@saathi.demo', 'Saathi Operations Admin', '+919000000003', 'admin', 'en')
    on conflict (email) do update
        set full_name = excluded.full_name
    returning id into v_admin_id;

    -- Demo Policy Document (embedding populated in Phase 7 RAG ingestion)
    insert into public.policy_documents (policy_code, title, insurer_name, version, language)
    values (
        'MOTOR-COMP-2026',
        'Comprehensive Motor Insurance Policy (Demo)',
        'Paytm Saathi Demo Insurer',
        '1.0',
        'en'
    )
    on conflict (policy_code) do update
        set title = excluded.title
    returning id into v_policy_id;

    insert into public.policy_chunks (policy_document_id, chunk_index, section_title, clause_ref, content, token_count)
    values (
        v_policy_id,
        0,
        'Accidental Damage Coverage',
        'Section 1.1',
        'The policy covers accidental external damage to the insured vehicle subject to valid RC, driving license, timely intimation, and applicable deductible.',
        24
    )
    on conflict (policy_document_id, chunk_index) do nothing;

    -- Demo Claim (triggers automatically create claim_events and audit_logs rows)
    insert into public.claims (
        claim_number,
        customer_id,
        assigned_agent_id,
        policy_number,
        vehicle_number,
        vehicle_make,
        vehicle_model,
        incident_date,
        incident_location,
        incident_summary,
        estimated_amount,
        status,
        priority
    ) values (
        'SAATHI-DEMO-001',
        v_customer_id,
        v_agent_id,
        'MOTOR-COMP-2026',
        'MH12AB1234',
        'Maruti Suzuki',
        'Baleno',
        current_date - 2,
        'Pune, Maharashtra',
        'Rear bumper dent at traffic signal (fictional demo claim).',
        18500.00,
        'SUBMITTED',
        'normal'
    )
    on conflict (claim_number) do update
        set assigned_agent_id = excluded.assigned_agent_id
    returning id into v_claim_id;

    -- Demo Chat Session
    select id into v_session_id
      from public.chat_sessions
     where claim_id = v_claim_id
       and customer_id = v_customer_id
     limit 1;

    if v_session_id is null then
        insert into public.chat_sessions (claim_id, customer_id, channel, language)
        values (v_claim_id, v_customer_id, 'web', 'hi')
        returning id into v_session_id;

        insert into public.chat_messages (session_id, sender, sender_user_id, message_text, language)
        values (
            v_session_id,
            'assistant',
            null,
            'Namaste! Your demo claim SAATHI-DEMO-001 has been registered. Please upload clear damage and number plate photos to proceed.',
            'en'
        );
    end if;
end $$;
