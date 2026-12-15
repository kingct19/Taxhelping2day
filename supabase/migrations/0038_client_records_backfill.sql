-- Clients now get their tasks and first conversation when they are created, not on every read.
insert into public.tasks (profile_id, kind, status, note)
select p.id, k.kind, 'open', ''
from public.profiles p
cross join (values ('invite'), ('kickoff'), ('review')) as k(kind)
where p.role = 'client'
on conflict (profile_id, kind) do nothing;

insert into public.conversations (profile_id, subject, channel, status, priority, starred, suggestions)
select
  p.id,
  case when p.name <> '' then p.name else p.email end,
  'chat',
  case when p.snoozed_until is not null and p.snoozed_until > now() then 'snoozed' else 'open' end,
  'none',
  coalesce(p.starred, false),
  array[
    'Could you send the documents still open on this file?',
    'I will review this and write back shortly.'
  ]
from public.profiles p
where p.role = 'client'
  and not exists (select 1 from public.conversations c where c.profile_id = p.id);

update public.messages m
set conversation_id = (
  select c.id from public.conversations c
  where c.profile_id = m.profile_id
  order by c.created_at
  limit 1
)
where m.conversation_id is null;

create index if not exists messages_profile_created on public.messages (profile_id, created_at);
create index if not exists conversations_profile on public.conversations (profile_id);
