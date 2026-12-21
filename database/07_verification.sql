-- Paytm Saathi Claims - Phase 1
-- File: 07_verification.sql
-- Purpose: Verify extensions, tables, RLS, policies, storage bucket, demo records,
--          invalid transition rejection, and SHA-256 audit hash chain integrity.

-- 1. Extensions
select extname, extversion
from pg_extension
where extname in ('pgcrypto', 'vector')
order by extname;

-- 2. All 13 core tables & RLS status
select
    c.relname as table_name,
    c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
      'app_users',
      'claims',
      'claim_documents',
      'document_checks',
      'policy_documents',
      'policy_chunks',
      'chat_sessions',
      'chat_messages',
      'claim_events',
      'human_reviews',
      'audit_chain_state',
      'audit_logs',
      'ai_runs'
  )
order by c.relname;

-- 3. Foreign key count
select count(*) as foreign_key_count
from information_schema.table_constraints
where table_schema = 'public'
  and constraint_type = 'FOREIGN KEY';

-- 4. RLS policies count per table
select
    tablename,
    count(*) as policy_count
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;

-- 5. Private storage bucket
select id, name, public, file_size_limit
from storage.buckets
where id = 'claim-files';

-- 6. Demo users and demo claim
select email, role, preferred_language
from public.app_users
where email in ('customer@saathi.demo', 'agent@saathi.demo', 'admin@saathi.demo')
order by role;

select claim_number, status, policy_number, vehicle_number
from public.claims
where claim_number = 'SAATHI-DEMO-001';

-- 7. Verify claim_events and audit hash chain
select count(*) as claim_event_count from public.claim_events;
select * from public.verify_audit_chain();

-- 8. Verify invalid claim transition is rejected (SUBMITTED -> CLOSED? Allowed; SUBMITTED -> UNDER_REVIEW? Rejected)
do $$
declare
    v_rejected boolean := false;
begin
    begin
        update public.claims
           set status = 'UNDER_REVIEW'
         where claim_number = 'SAATHI-DEMO-001';
    exception
        when invalid_parameter_value then
            v_rejected := true;
    end;

    if not v_rejected then
        raise exception 'VERIFICATION FAILED: invalid transition SUBMITTED -> UNDER_REVIEW was not rejected!';
    end if;

    raise notice 'VERIFICATION PASSED: invalid transition SUBMITTED -> UNDER_REVIEW was properly rejected.';
end $$;
