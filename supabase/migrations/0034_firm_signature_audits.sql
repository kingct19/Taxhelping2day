create table if not exists public.firm_signature_audits (
  id uuid primary key,
  signed_at timestamptz not null,
  signer_name text not null,
  signer_email text not null,
  document_name text not null,
  template_ref uuid,
  return_id uuid,
  packet_id uuid,
  submission_id bigint,
  signature_sha256 text not null,
  date_label text not null
);

alter table public.firm_signature_audits enable row level security;
revoke all on public.firm_signature_audits from anon, authenticated;
grant select, insert on public.firm_signature_audits to service_role;

alter table public.signing_packets
  add column if not exists firm_signed_at timestamptz,
  add column if not exists firm_signer_name text,
  add column if not exists firm_signature_sha256 text;
