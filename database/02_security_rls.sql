-- Paytm Saathi Claims - Phase 1
-- File: 02_security_rls.sql
-- Purpose: Authorization helpers and Row Level Security policies.
-- Note: Backend must set transaction-local context before querying under RLS:
--   SET LOCAL app.current_user_id = '<uuid>';
--   SET LOCAL app.current_user_role = 'customer' | 'agent' | 'admin';
-- Supabase service_role bypasses RLS, so API-level ownership checks remain mandatory.

create or replace function public.current_app_user_id()
returns uuid
language sql
stable
as $$
    select nullif(current_setting('app.current_user_id', true), '')::uuid;
$$;

create or replace function public.current_app_user_role()
returns text
language sql
stable
as $$
    select nullif(current_setting('app.current_user_role', true), '');
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
    select public.current_app_user_role() = 'admin';
$$;

create or replace function public.is_agent()
returns boolean
language sql
stable
as $$
    select public.current_app_user_role() = 'agent';
$$;

create or replace function public.can_access_claim(p_claim_id uuid)
returns boolean
language sql
stable
as $$
    select exists (
        select 1
        from public.claims c
        where c.id = p_claim_id
          and (
              public.is_admin()
              or c.customer_id = public.current_app_user_id()
              or (public.is_agent() and c.assigned_agent_id = public.current_app_user_id())
          )
    );
$$;

-- app_users
drop policy if exists app_users_select_self_or_admin on public.app_users;
create policy app_users_select_self_or_admin on public.app_users
    for select
    using (
        id = public.current_app_user_id()
        or public.is_admin()
        or (public.is_agent() and role = 'customer')
    );

drop policy if exists app_users_update_self_or_admin on public.app_users;
create policy app_users_update_self_or_admin on public.app_users
    for update
    using (id = public.current_app_user_id() or public.is_admin())
    with check (id = public.current_app_user_id() or public.is_admin());

-- claims
drop policy if exists claims_select_policy on public.claims;
create policy claims_select_policy on public.claims
    for select
    using (
        public.is_admin()
        or customer_id = public.current_app_user_id()
        or (public.is_agent() and assigned_agent_id = public.current_app_user_id())
    );

drop policy if exists claims_insert_policy on public.claims;
create policy claims_insert_policy on public.claims
    for insert
    with check (
        public.is_admin()
        or customer_id = public.current_app_user_id()
    );

drop policy if exists claims_update_policy on public.claims;
create policy claims_update_policy on public.claims
    for update
    using (
        public.is_admin()
        or (public.is_agent() and assigned_agent_id = public.current_app_user_id())
    )
    with check (
        public.is_admin()
        or (public.is_agent() and assigned_agent_id = public.current_app_user_id())
    );

-- claim_documents
drop policy if exists claim_documents_select_policy on public.claim_documents;
create policy claim_documents_select_policy on public.claim_documents
    for select
    using (public.can_access_claim(claim_id));

drop policy if exists claim_documents_insert_policy on public.claim_documents;
create policy claim_documents_insert_policy on public.claim_documents
    for insert
    with check (
        public.can_access_claim(claim_id)
        and uploaded_by = public.current_app_user_id()
    );

-- document_checks
drop policy if exists document_checks_select_policy on public.document_checks;
create policy document_checks_select_policy on public.document_checks
    for select
    using (
        exists (
            select 1
            from public.claim_documents d
            where d.id = document_id
              and public.can_access_claim(d.claim_id)
        )
    );

drop policy if exists document_checks_admin_write_policy on public.document_checks;
create policy document_checks_admin_write_policy on public.document_checks
    for all
    using (public.is_admin())
    with check (public.is_admin());

-- policy_documents & policy_chunks (read-only for authenticated app users; admin writes)
drop policy if exists policy_documents_select_policy on public.policy_documents;
create policy policy_documents_select_policy on public.policy_documents
    for select
    using (is_active = true or public.is_admin());

drop policy if exists policy_documents_admin_write_policy on public.policy_documents;
create policy policy_documents_admin_write_policy on public.policy_documents
    for all
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists policy_chunks_select_policy on public.policy_chunks;
create policy policy_chunks_select_policy on public.policy_chunks
    for select
    using (
        public.is_admin()
        or exists (
            select 1
            from public.policy_documents p
            where p.id = policy_document_id
              and p.is_active = true
        )
    );

drop policy if exists policy_chunks_admin_write_policy on public.policy_chunks;
create policy policy_chunks_admin_write_policy on public.policy_chunks
    for all
    using (public.is_admin())
    with check (public.is_admin());

-- chat_sessions
drop policy if exists chat_sessions_select_policy on public.chat_sessions;
create policy chat_sessions_select_policy on public.chat_sessions
    for select
    using (
        public.is_admin()
        or customer_id = public.current_app_user_id()
        or (claim_id is not null and public.can_access_claim(claim_id))
    );

drop policy if exists chat_sessions_insert_policy on public.chat_sessions;
create policy chat_sessions_insert_policy on public.chat_sessions
    for insert
    with check (
        public.is_admin()
        or customer_id = public.current_app_user_id()
    );

-- chat_messages
drop policy if exists chat_messages_select_policy on public.chat_messages;
create policy chat_messages_select_policy on public.chat_messages
    for select
    using (
        exists (
            select 1
            from public.chat_sessions s
            where s.id = session_id
              and (
                  public.is_admin()
                  or s.customer_id = public.current_app_user_id()
                  or (s.claim_id is not null and public.can_access_claim(s.claim_id))
              )
        )
    );

drop policy if exists chat_messages_insert_policy on public.chat_messages;
create policy chat_messages_insert_policy on public.chat_messages
    for insert
    with check (
        exists (
            select 1
            from public.chat_sessions s
            where s.id = session_id
              and (
                  public.is_admin()
                  or s.customer_id = public.current_app_user_id()
                  or (s.claim_id is not null and public.can_access_claim(s.claim_id))
              )
        )
    );

-- claim_events (read by claim stakeholders, written by triggers/admin)
drop policy if exists claim_events_select_policy on public.claim_events;
create policy claim_events_select_policy on public.claim_events
    for select
    using (public.can_access_claim(claim_id));

drop policy if exists claim_events_admin_insert_policy on public.claim_events;
create policy claim_events_admin_insert_policy on public.claim_events
    for insert
    with check (public.is_admin());

-- human_reviews
drop policy if exists human_reviews_select_policy on public.human_reviews;
create policy human_reviews_select_policy on public.human_reviews
    for select
    using (
        public.is_admin()
        or (public.is_agent() and public.can_access_claim(claim_id))
    );

drop policy if exists human_reviews_insert_policy on public.human_reviews;
create policy human_reviews_insert_policy on public.human_reviews
    for insert
    with check (
        reviewer_id = public.current_app_user_id()
        and (
            public.is_admin()
            or (public.is_agent() and public.can_access_claim(claim_id))
        )
    );

-- audit_chain_state (admin read-only)
drop policy if exists audit_chain_state_admin_only on public.audit_chain_state;
create policy audit_chain_state_admin_only on public.audit_chain_state
    for select
    using (public.is_admin());

-- audit_logs (admin read-only; no direct client writes)
drop policy if exists audit_logs_select_policy on public.audit_logs;
create policy audit_logs_select_policy on public.audit_logs
    for select
    using (public.is_admin());

-- ai_runs (admin read-only; assigned agent may view claim runs)
drop policy if exists ai_runs_select_policy on public.ai_runs;
create policy ai_runs_select_policy on public.ai_runs
    for select
    using (
        public.is_admin()
        or (public.is_agent() and claim_id is not null and public.can_access_claim(claim_id))
    );

-- Storage policies: deny direct anonymous access to private claim-files bucket
drop policy if exists claim_files_no_public_select on storage.objects;
create policy claim_files_no_public_select on storage.objects
    for select
    using (
        bucket_id = 'claim-files'
        and public.is_admin()
    );
