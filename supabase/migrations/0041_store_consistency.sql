delete from public.firm_signature_audits a
using public.firm_signature_audits b
where a.packet_id is not null
  and a.packet_id = b.packet_id
  and (a.signed_at, a.id) > (b.signed_at, b.id);

create unique index if not exists firm_signature_audits_packet_idx
  on public.firm_signature_audits (packet_id)
  where packet_id is not null;

create or replace function public.bump_conversation_unread(conversation uuid, at timestamptz)
returns void
language sql
as $$
  update public.conversations
  set unread_count = unread_count + 1, updated_at = at
  where id = conversation;
$$;

revoke all on function public.bump_conversation_unread(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.bump_conversation_unread(uuid, timestamptz) to service_role;
