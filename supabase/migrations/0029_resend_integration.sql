alter table public.firm_connections drop constraint if exists firm_connections_provider_check;

alter table public.firm_connections
  add constraint firm_connections_provider_check
  check (provider in ('google', 'monday', 'quickbooks', 'resend'));
