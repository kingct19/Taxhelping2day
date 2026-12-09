alter table public.automations
  add column if not exists smartdoc_template_id uuid;

insert into public.automations (
  id, name, enabled, trigger_kind, event, stage, after_days,
  move_to_stage, email_subject, email_body, smartdoc_template_id, position
) values (
  'a1000000-0000-4000-8000-000000000010',
  'Send payment authorization',
  true,
  'entered_stage',
  null,
  'documents',
  null,
  null,
  null,
  null,
  null,
  9
) on conflict (id) do nothing;
