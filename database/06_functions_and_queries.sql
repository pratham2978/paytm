-- Paytm Saathi Claims - Phase 1
-- File: 06_functions_and_queries.sql
-- Purpose: Reference SQL queries for backend integration (NOT a required migration).

-- 1. Customer claim list
select
    c.id,
    c.claim_number,
    c.policy_number,
    c.vehicle_number,
    c.status,
    c.estimated_amount,
    c.created_at,
    c.updated_at
from public.claims c
where c.customer_id = public.current_app_user_id()
order by c.created_at desc;

-- 2. Full claim details with stakeholder names
select
    c.*,
    cust.full_name as customer_name,
    cust.email as customer_email,
    ag.full_name as agent_name,
    ag.email as agent_email
from public.claims c
join public.app_users cust on cust.id = c.customer_id
left join public.app_users ag on ag.id = c.assigned_agent_id
where c.claim_number = 'SAATHI-DEMO-001';

-- 3. Document history with latest verification checks
select
    d.id,
    d.doc_type,
    d.original_filename,
    d.storage_path,
    d.verification_status,
    d.created_at,
    dc.check_type,
    dc.status as check_status,
    dc.confidence,
    dc.detected_plate
from public.claim_documents d
left join public.document_checks dc on dc.document_id = d.id
where d.claim_id = (select id from public.claims where claim_number = 'SAATHI-DEMO-001')
order by d.created_at desc, dc.checked_at desc nulls last;

-- 4. Conversation history for a claim
select
    s.id as session_id,
    m.sender,
    m.message_text,
    m.language,
    m.citations,
    m.created_at
from public.chat_sessions s
join public.chat_messages m on m.session_id = s.id
where s.claim_id = (select id from public.claims where claim_number = 'SAATHI-DEMO-001')
order by m.created_at asc;

-- 5. Policy vector similarity search template (parameter :query_embedding is vector(384))
-- select
--     pc.id,
--     pd.policy_code,
--     pc.section_title,
--     pc.clause_ref,
--     pc.content,
--     1 - (pc.embedding <=> :query_embedding::vector(384)) as similarity
-- from public.policy_chunks pc
-- join public.policy_documents pd on pd.id = pc.policy_document_id
-- where pd.is_active = true
--   and pc.embedding is not null
--   and 1 - (pc.embedding <=> :query_embedding::vector(384)) >= 0.70
-- order by pc.embedding <=> :query_embedding::vector(384)
-- limit 5;

-- 6. Audit chain verification
select * from public.verify_audit_chain();

-- 7. Recent AI execution telemetry
select
    id,
    claim_id,
    task_type,
    model_name,
    latency_ms,
    status,
    created_at
from public.ai_runs
order by created_at desc
limit 50;
