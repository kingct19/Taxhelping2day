alter table public.invoices add column if not exists lines jsonb not null default '[]'::jsonb;

alter table public.invoices drop constraint if exists invoices_return_id_key;
