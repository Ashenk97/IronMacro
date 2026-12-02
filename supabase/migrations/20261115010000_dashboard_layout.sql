-- Persist customizable bento grid order + spans on the profile row.

alter table public.profiles
  add column dashboard_layout jsonb not null default '{}'::jsonb;

alter table public.profiles
  add constraint profiles_dashboard_layout_object_check
  check (jsonb_typeof(dashboard_layout) = 'object');

comment on column public.profiles.dashboard_layout is
  'Serialized bento dashboard layout: { version: 1, widgets: [{ id, span }] }. Empty object uses app defaults.';
