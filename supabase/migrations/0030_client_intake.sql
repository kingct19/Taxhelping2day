alter table public.profiles
  add column if not exists intake jsonb not null default '{}'::jsonb;
