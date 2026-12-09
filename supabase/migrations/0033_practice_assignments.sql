create table if not exists public.practice_assignments (
  id text primary key,
  assignments jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.practice_assignments enable row level security;
revoke all on public.practice_assignments from anon, authenticated;
grant select, insert, update on public.practice_assignments to service_role;
