alter table public.signatures drop constraint if exists signatures_kind_check;
alter table public.signatures add constraint signatures_kind_check
  check (kind in ('engagement', 'poa', 'poa_spouse', 'poa_business', 'bank'));

alter table public.filing_ledgers
  add column if not exists rejection_code text not null default '',
  add column if not exists rejection_owner text not null default '';

alter table public.filing_ledgers drop constraint if exists filing_ledgers_rejection_owner_check;
alter table public.filing_ledgers add constraint filing_ledgers_rejection_owner_check
  check (rejection_owner in ('', 'internal', 'client'));

alter table public.filing_ledgers drop constraint if exists filing_ledgers_rejection_code_check;
alter table public.filing_ledgers add constraint filing_ledgers_rejection_code_check
  check (length(rejection_code) <= 40);
