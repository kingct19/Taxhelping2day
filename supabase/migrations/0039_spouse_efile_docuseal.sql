alter table public.efile_authorizations drop constraint if exists efile_authorizations_method_check;
alter table public.efile_authorizations
  add constraint efile_authorizations_method_check check (method is null or method in ('manual', 'attested', 'docuseal'));
