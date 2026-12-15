alter table public.profiles
  add column if not exists archived_at timestamptz;

alter table public.documents
  add column if not exists deleted_at timestamptz;

create index if not exists documents_profile_live_idx
  on public.documents (profile_id)
  where deleted_at is null;
