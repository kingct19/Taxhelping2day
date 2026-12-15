alter table public.firm_connections drop constraint if exists firm_connections_provider_check;

alter table public.firm_connections
  add constraint firm_connections_provider_check
  check (provider in ('google', 'monday', 'quickbooks', 'resend', 'stripe'));

create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  account text not null default '',
  received_at timestamptz not null default now()
);

alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;
grant select, insert, update, delete on public.stripe_events to service_role;
