-- PROPOSED ONLY. DO NOT APPLY TO PRODUCTION WITHOUT REVIEW AND EXPLICIT APPROVAL.
-- This migration is a design scaffold, not a complete deployable integration.
-- It deliberately does not modify public.resources, existing policies, storage, or Edge Functions.

create table if not exists public.ai_publication_requests (
  id uuid primary key default gen_random_uuid(),
  draft_version integer not null default 1 check (draft_version > 0),
  status text not null default 'pending'
    check (status in ('pending','rejected','published','cancelled')),
  title text not null,
  subject text,
  education_stage text,
  class_level text,
  term text,
  resource_type text,
  description text,
  content jsonb,
  private_file_path text,
  content_hash text not null,
  created_by text not null default 'ai',
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  rejection_reason text,
  published_resource_id bigint references public.resources(id),
  published_at timestamptz,
  unique (id, draft_version)
);

create table if not exists public.ai_publication_audit (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.ai_publication_requests(id),
  draft_version integer not null,
  event text not null check (event in ('draft_created','version_changed','rejected','published','publish_failed')),
  actor_id uuid references auth.users(id),
  content_hash text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.ai_publication_requests enable row level security;
alter table public.ai_publication_audit enable row level security;

-- Admins can review requests. No public/student access.
create policy "AI publication requests admins read"
on public.ai_publication_requests for select to authenticated
using (public.is_agu_admin());

create policy "AI publication audit admins read"
on public.ai_publication_audit for select to authenticated
using (public.is_agu_admin());

-- Intentionally no browser INSERT/UPDATE/DELETE policies.
-- Draft creation, rejection, approval and publication must be implemented
-- through server-side functions that validate JWT, AAL2, admin membership,
-- content hash, request state and append-only audit rules.
-- Do not deploy this scaffold until those functions and storage isolation
-- have been fully implemented and reviewed.
