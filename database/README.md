# Paytm Saathi Claims — Phase 1 Database

PostgreSQL + Supabase database foundation for **Paytm Saathi Claims**.

## Files & Execution Order

Run each SQL migration separately in the Supabase SQL Editor in this exact order:

1. `00_extensions_and_types.sql` — Enables `pgcrypto` and `vector`, defines shared enums.
2. `01_schema.sql` — Creates all 13 tables, constraints, indexes, `updated_at` triggers, RLS activation, and private storage bucket `claim-files`.
3. `02_security_rls.sql` — Creates authorization helper functions and RLS policies.
4. `03_workflow_and_events.sql` — Enforces the claim status state machine and writes automatic `claim_events`.
5. `04_audit.sql` — Implements the SHA-256 tamper-evident audit hash chain and claim audit triggers.
6. `05_seed_demo.sql` — Inserts fictional demo accounts (`customer@saathi.demo`, `agent@saathi.demo`, `admin@saathi.demo`), policy metadata, claim `SAATHI-DEMO-001`, and a starter chat session.
7. `07_verification.sql` — Runs verification checks for extensions, tables, RLS, policies, storage bucket, demo records, invalid transition rejection, and audit chain validity.

`06_functions_and_queries.sql` is a reference file for backend integration and does not need to be executed as a migration.

## Security Notes

- Custom RLS policies rely on transaction-local settings set by the Node.js API:
  ```sql
  SET LOCAL app.current_user_id = '<uuid>';
  SET LOCAL app.current_user_role = 'customer' | 'agent' | 'admin';
  ```
- A Supabase `service_role` connection bypasses RLS. The Node.js API must enforce ownership and role checks whenever using `service_role`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend or Python AI engine.
- The SHA-256 audit hash chain is tamper-evident against normal users; a database superuser can still bypass triggers.
