create table if not exists public.inbox_saved_replies (
  id text primary key,
  replies jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.inbox_saved_replies enable row level security;
revoke all on public.inbox_saved_replies from anon, authenticated;
grant select, insert, update on public.inbox_saved_replies to service_role;
