-- A G U LIBRARY AI publication approval foundation
-- PREPARED ONLY. Do not apply until reviewed and separately authorised.
-- Draft rows are private by default: RLS is enabled and no client write policies exist.

create table if not exists public.ai_publication_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text,
  education_stage text,
  class_level text,
  term text,
  resource_type text not null,
  draft_payload jsonb not null,
  draft_storage_paths text[] not null default '{}',
  content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','published','cancelled')),
  created_by text not null default 'ai',
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  reviewed_sha256 text,
  rejection_reason text,
  published_resource_id bigint references public.resources(id),
  published_at timestamptz,
  constraint ai_publication_review_consistency check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or
    (status <> 'pending' and status in ('approved','rejected','published','cancelled'))
  )
);

create index if not exists ai_publication_requests_status_created_idx
  on public.ai_publication_requests(status, created_at desc);

alter table public.ai_publication_requests enable row level security;

drop policy if exists "AAL2 admins can view AI publication requests" on public.ai_publication_requests;
create policy "AAL2 admins can view AI publication requests"
  on public.ai_publication_requests
  for select to authenticated
  using (
    public.is_agu_admin()
    and (auth.jwt() ->> 'aal') = 'aal2'
  );

create table if not exists public.ai_publication_audit (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.ai_publication_requests(id),
  event text not null check (event in ('draft_created','approved','rejected','approval_invalidated','published','publish_failed')),
  actor_user_id uuid references auth.users(id),
  actor_type text not null check (actor_type in ('ai_service','admin','system')),
  content_sha256 text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_publication_audit_request_created_idx
  on public.ai_publication_audit(request_id, created_at);

alter table public.ai_publication_audit enable row level security;

drop policy if exists "AAL2 admins can view AI publication audit" on public.ai_publication_audit;
create policy "AAL2 admins can view AI publication audit"
  on public.ai_publication_audit
  for select to authenticated
  using (
    public.is_agu_admin()
    and (auth.jwt() ->> 'aal') = 'aal2'
  );

-- Human approval is tied to the exact content fingerprint.
-- This function changes approval state only; it does not publish resources.
create or replace function public.agu_approve_ai_publication(
  p_request_id uuid,
  p_expected_sha256 text
) returns public.ai_publication_requests
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_row public.ai_publication_requests;
begin
  if auth.uid() is null
     or not public.is_agu_admin()
     or (auth.jwt() ->> 'aal') <> 'aal2' then
    raise exception 'A verified AAL2 administrator session is required';
  end if;

  select * into v_row
  from public.ai_publication_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Draft request not found';
  end if;

  if v_row.status <> 'pending' then
    raise exception 'Only pending drafts can be approved';
  end if;

  if v_row.content_sha256 <> lower(p_expected_sha256) then
    raise exception 'Draft fingerprint changed; review the current version again';
  end if;

  update public.ai_publication_requests
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      reviewed_sha256 = v_row.content_sha256
  where id = p_request_id
  returning * into v_row;

  insert into public.ai_publication_audit
    (request_id,event,actor_user_id,actor_type,content_sha256,details)
  values
    (p_request_id,'approved',auth.uid(),'admin',v_row.content_sha256,
     jsonb_build_object('approval_scope','exact_fingerprint'));

  return v_row;
end;
$$;

create or replace function public.agu_reject_ai_publication(
  p_request_id uuid,
  p_expected_sha256 text,
  p_reason text default null
) returns public.ai_publication_requests
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_row public.ai_publication_requests;
begin
  if auth.uid() is null
     or not public.is_agu_admin()
     or (auth.jwt() ->> 'aal') <> 'aal2' then
    raise exception 'A verified AAL2 administrator session is required';
  end if;

  select * into v_row
  from public.ai_publication_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Draft request not found';
  end if;

  if v_row.status <> 'pending' then
    raise exception 'Only pending drafts can be rejected';
  end if;

  if v_row.content_sha256 <> lower(p_expected_sha256) then
    raise exception 'Draft fingerprint changed; review the current version again';
  end if;

  update public.ai_publication_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      reviewed_sha256 = v_row.content_sha256,
      rejection_reason = nullif(trim(p_reason),'')
  where id = p_request_id
  returning * into v_row;

  insert into public.ai_publication_audit
    (request_id,event,actor_user_id,actor_type,content_sha256,details)
  values
    (p_request_id,'rejected',auth.uid(),'admin',v_row.content_sha256,
     jsonb_build_object('reason',nullif(trim(p_reason),'')));

  return v_row;
end;
$$;

revoke all on function public.agu_approve_ai_publication(uuid,text) from public, anon;
revoke all on function public.agu_reject_ai_publication(uuid,text,text) from public, anon;
grant execute on function public.agu_approve_ai_publication(uuid,text) to authenticated;
grant execute on function public.agu_reject_ai_publication(uuid,text,text) to authenticated;

comment on table public.ai_publication_requests is
  'Private AI-prepared drafts. Approval is per exact SHA-256 fingerprint; this table does not itself publish resources.';
comment on table public.ai_publication_audit is
  'Audit trail for AI draft preparation, human review and publication workflow.';
