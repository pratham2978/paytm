-- Paytm Saathi Claims - Phase 1
-- File: 00_extensions_and_types.sql
-- Purpose: Enable required PostgreSQL extensions and define shared enum types.

create extension if not exists pgcrypto;
create extension if not exists vector;

do $$
begin
    create type public.user_role as enum ('customer', 'agent', 'admin');
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type public.claim_status as enum (
        'SUBMITTED',
        'DOCUMENT_PENDING',
        'SURVEY',
        'VERIFICATION',
        'HUMAN_REVIEW',
        'UNDER_REVIEW',
        'CLOSED'
    );
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type public.document_type as enum (
        'rc_book',
        'driving_license',
        'policy_copy',
        'fir',
        'damage_photo',
        'number_plate_photo',
        'repair_estimate',
        'other'
    );
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type public.verification_status as enum (
        'PENDING',
        'PASSED',
        'FAILED',
        'NEEDS_REVIEW'
    );
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type public.review_decision as enum (
        'APPROVE',
        'REJECT',
        'REQUEST_INFO',
        'ESCALATE'
    );
exception
    when duplicate_object then null;
end $$;

do $$
begin
    create type public.chat_sender as enum (
        'customer',
        'assistant',
        'agent',
        'system'
    );
exception
    when duplicate_object then null;
end $$;
