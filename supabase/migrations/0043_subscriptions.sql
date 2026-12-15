create table if not exists public.subscriptions (
  profile_id text primary key,
  provider text not null default 'stripe' check (provider in ('stripe', 'quickbooks')),
  external_id text not null,
  tier text not null check (tier in ('basic', 'mid', 'full')),
  amount_cents integer not null check (amount_cents > 0),
  status text not null check (status in ('pending', 'active', 'past_due', 'canceled')),
  started_at timestamptz not null default now(),
  canceled_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (provider, external_id)
);

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
