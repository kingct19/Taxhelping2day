create table public.firm_connections (
  provider text primary key check (provider in ('google', 'monday', 'quickbooks')),
  token_encrypted text,
  refresh_encrypted text,
  expires_at timestamptz,
  account_label text not null default '',
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.integration_links (
  provider text not null,
  purpose text not null,
  profile_id text,
  return_id text,
  subject_id text not null,
  external_id text not null,
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (provider, purpose, subject_id)
);

create table public.integration_pushes (
  provider text not null,
  action text not null,
  profile_id text,
  return_id text,
  subject_id text not null,
  status text not null check (status in ('pending', 'sent', 'failed')),
  error text not null default '',
  updated_at timestamptz not null default now(),
  primary key (provider, action, subject_id)
);

create table public.oauth_states (
  state text primary key,
  provider text not null,
  payload text not null default '',
  created_at timestamptz not null default now()
);

alter table public.firm_connections enable row level security;
alter table public.integration_links enable row level security;
alter table public.integration_pushes enable row level security;
alter table public.oauth_states enable row level security;

revoke all on public.firm_connections from anon, authenticated;
revoke all on public.integration_links from anon, authenticated;
revoke all on public.integration_pushes from anon, authenticated;
revoke all on public.oauth_states from anon, authenticated;

grant select, insert, update, delete on public.firm_connections to service_role;
grant select, insert, update, delete on public.integration_links to service_role;
grant select, insert, update, delete on public.integration_pushes to service_role;
grant select, insert, update, delete on public.oauth_states to service_role;
