create table if not exists public.notification_preferences (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  prefs jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_mail (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  event text not null,
  subject text not null,
  body text not null,
  dedupe_key text not null default '',
  status text not null default 'pending' check (status in ('pending', 'held', 'sent')),
  channel text not null default 'email' check (channel in ('email', 'app')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create unique index if not exists notification_mail_dedupe
  on public.notification_mail (profile_id, channel, dedupe_key)
  where dedupe_key <> '';

alter table public.notification_preferences enable row level security;
alter table public.notification_mail enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
revoke all on public.notification_mail from anon, authenticated;
grant select, insert, update, delete on public.notification_preferences to service_role;
grant select, insert, update, delete on public.notification_mail to service_role;
