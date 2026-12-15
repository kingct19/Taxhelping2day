alter table public.profiles
  drop constraint if exists profiles_staff_rank_check;

alter table public.profiles
  add constraint profiles_staff_rank_check check (staff_rank in ('owner', 'admin', 'staff'));

alter table public.profiles
  add column if not exists staff_access jsonb;

create table if not exists public.staff_access_defaults (
  id text primary key,
  access jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.staff_access_defaults enable row level security;
revoke all on public.staff_access_defaults from anon, authenticated;
grant select, insert, update on public.staff_access_defaults to service_role;
