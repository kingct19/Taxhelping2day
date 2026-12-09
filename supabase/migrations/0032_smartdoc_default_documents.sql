insert into public.automations (
  id, name, enabled, trigger_kind, event, stage, after_days,
  move_to_stage, email_subject, email_body, smartdoc_template_id, position
) values
  ('a1000000-0000-4000-8000-000000000011', 'Send engagement letter', true, 'entered_stage', null, 'documents', null, null, null, null, null, 10),
  ('a1000000-0000-4000-8000-000000000012', 'Send business engagement letter', true, 'entered_stage', null, 'documents', null, null, null, null, null, 11),
  ('a1000000-0000-4000-8000-000000000013', 'Send Form 2848, taxpayer', true, 'entered_stage', null, 'documents', null, null, null, null, null, 12),
  ('a1000000-0000-4000-8000-000000000014', 'Send Form 2848, spouse', true, 'entered_stage', null, 'documents', null, null, null, null, null, 13),
  ('a1000000-0000-4000-8000-000000000015', 'Send Form 2848, business', true, 'entered_stage', null, 'documents', null, null, null, null, null, 14)
on conflict (id) do nothing;
