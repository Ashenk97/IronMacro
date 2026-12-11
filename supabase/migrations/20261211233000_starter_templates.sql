-- Starter workout templates and the flag that marks an imported recipe.
-- Catalog rows stay shared. These tables are owned by one profile.
-- master_exercises and master_foods keep bigint identity keys. This migration
-- does not add a target_muscle column.

alter table public.user_recipes
  add column is_starter_template boolean not null default false;

comment on column public.user_recipes.is_starter_template is
  'True when importStarterTemplates wrote this row. A profile can have the same recipe name on a hand-entered row.';

create unique index user_recipes_starter_name_key
  on public.user_recipes (profile_id, name)
  where is_starter_template;

create table public.workout_templates (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null,
  name text not null,
  focus text not null default 'hypertrophy',
  is_starter_template boolean not null default false,
  days jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_templates_slug_check check (
    char_length(slug) between 1 and 80
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint workout_templates_name_check check (char_length(btrim(name)) between 1 and 80),
  constraint workout_templates_focus_check check (focus in ('hypertrophy')),
  constraint workout_templates_days_check check (jsonb_typeof(days) = 'array'),
  constraint workout_templates_profile_slug_key unique (profile_id, slug)
);

comment on table public.workout_templates is
  'A reusable training template. days is an ordered list of sessions; each exercise stores master_exercise_id, sets, rep_min, rep_max, and rpe.';
comment on column public.workout_templates.is_starter_template is
  'True when importStarterTemplates wrote this row.';

create index workout_templates_profile_idx
  on public.workout_templates (profile_id, slug);

create trigger workout_templates_set_updated_at
  before update on public.workout_templates
  for each row execute function private.set_updated_at();

alter table public.workout_templates enable row level security;
alter table public.workout_templates force row level security;

create policy workout_templates_select_own
  on public.workout_templates
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy workout_templates_insert_own
  on public.workout_templates
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy workout_templates_update_own
  on public.workout_templates
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy workout_templates_delete_own
  on public.workout_templates
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

grant select, insert, update, delete on table public.workout_templates to authenticated;
grant select, insert, update, delete on table public.workout_templates to service_role;
grant usage, select on sequence public.workout_templates_id_seq to authenticated, service_role;
