-- IronMacro fitness schema.
-- Catalog tables are shared dictionaries. Log tables are personal records.
-- Weight is stored in kilograms. profiles.unit_system is a display preference.
-- Hypertrophy volume is one workout_sets row per set, so 8-15+ rep sets and
-- long sessions are ordinary rows: sum(reps) and sum(tonnage_kg).

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Functions. private is not exposed by the Data API.
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create or replace function private.snapshot_meal_nutrients()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  food_calories numeric;
  food_protein numeric;
  food_carbs numeric;
  food_fat numeric;
  food_fiber numeric;
begin
  select calories_kcal, protein_g, carbs_g, fat_g, fiber_g
    into food_calories, food_protein, food_carbs, food_fat, food_fiber
  from public.master_foods
  where id = new.food_id;

  if not found then
    raise exception 'master food % does not exist', new.food_id
      using errcode = 'foreign_key_violation';
  end if;

  -- Snapshot the dictionary at write time so later catalog edits do not
  -- rewrite what the user logged.
  new.calories_kcal := round(food_calories * new.servings, 2);
  new.protein_g := round(food_protein * new.servings, 2);
  new.carbs_g := round(food_carbs * new.servings, 2);
  new.fat_g := round(food_fat * new.servings, 2);
  new.fiber_g := round(food_fiber * new.servings, 2);
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.snapshot_meal_nutrients() from public, anon, authenticated;

grant usage on schema private to authenticated, service_role, supabase_auth_admin;
grant execute on function private.set_updated_at() to authenticated, service_role;
grant execute on function private.snapshot_meal_nutrients() to authenticated, service_role;
grant execute on function private.handle_new_user() to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  birth_date date,
  sex text,
  height_cm numeric(5, 1),
  body_weight_kg numeric(5, 2),
  unit_system text not null default 'metric',
  training_focus text not null default 'hypertrophy',
  target_rep_min smallint not null default 8,
  target_rep_max smallint not null default 15,
  timezone text not null default 'UTC',
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_sex_check check (
    sex is null
    or sex in ('female', 'male', 'other', 'prefer_not_to_say')
  ),
  constraint profiles_height_check check (
    height_cm is null or (height_cm > 0 and height_cm < 300)
  ),
  constraint profiles_body_weight_check check (
    body_weight_kg is null or (body_weight_kg > 0 and body_weight_kg < 500)
  ),
  constraint profiles_unit_system_check check (unit_system in ('metric', 'imperial')),
  constraint profiles_training_focus_check check (
    training_focus in ('hypertrophy', 'strength', 'endurance', 'general')
  ),
  constraint profiles_target_rep_min_check check (target_rep_min between 1 and 100),
  constraint profiles_target_rep_max_check check (target_rep_max between 1 and 100),
  constraint profiles_target_rep_order_check check (target_rep_min <= target_rep_max),
  constraint profiles_preferences_object_check check (jsonb_typeof(preferences) = 'object')
);

comment on table public.profiles is
  'One row per auth user. preferences is app-specific data and must not be used for authorization.';
comment on column public.profiles.target_rep_min is
  'Default hypertrophy range starts at 8 reps.';
comment on column public.profiles.target_rep_max is
  'Default hypertrophy range ends at 15 reps. Higher values are allowed.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- master_exercises
-- ---------------------------------------------------------------------------

create table public.master_exercises (
  id bigint generated always as identity primary key,
  slug text not null,
  name text not null,
  aliases text[] not null default '{}',
  description text,
  movement_pattern text,
  mechanic text,
  equipment text,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  is_unilateral boolean not null default false,
  default_rep_min smallint not null default 8,
  default_rep_max smallint not null default 15,
  instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint master_exercises_slug_key unique (slug),
  constraint master_exercises_mechanic_check check (
    mechanic is null or mechanic in ('compound', 'isolation')
  ),
  constraint master_exercises_rep_min_check check (default_rep_min between 1 and 100),
  constraint master_exercises_rep_max_check check (default_rep_max between 1 and 100),
  constraint master_exercises_rep_order_check check (default_rep_min <= default_rep_max)
);

comment on table public.master_exercises is
  'Shared exercise dictionary. Clients may read it. Catalog writes use the service role.';
comment on column public.master_exercises.default_rep_min is
  'Suggested hypertrophy floor. Logged sets may use any legal rep count.';
comment on column public.master_exercises.default_rep_max is
  'Suggested hypertrophy ceiling of 15. Programs may prescribe more.';

create index master_exercises_name_trgm_idx
  on public.master_exercises
  using gin (name extensions.gin_trgm_ops);

create index master_exercises_primary_muscles_idx
  on public.master_exercises
  using gin (primary_muscles);

create trigger master_exercises_set_updated_at
  before update on public.master_exercises
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- workout_logs and workout_sets
-- ---------------------------------------------------------------------------

create table public.workout_logs (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  performed_on date not null,
  started_at timestamptz,
  ended_at timestamptz,
  title text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_logs_id_profile_key unique (id, profile_id),
  constraint workout_logs_time_check check (
    ended_at is null or started_at is null or ended_at >= started_at
  )
);

comment on table public.workout_logs is
  'A training session owned by one profile.';

create index workout_logs_profile_performed_idx
  on public.workout_logs (profile_id, performed_on desc);

create trigger workout_logs_set_updated_at
  before update on public.workout_logs
  for each row execute function private.set_updated_at();

create table public.workout_sets (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  workout_log_id bigint not null,
  master_exercise_id bigint not null references public.master_exercises (id) on delete restrict,
  set_number smallint not null,
  set_kind text not null default 'working',
  weight_kg numeric(6, 2) not null default 0,
  reps smallint not null,
  rpe numeric(3, 1),
  reps_in_reserve smallint,
  rest_seconds integer,
  notes text,
  tonnage_kg numeric(10, 2) generated always as (weight_kg * reps) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sets_log_profile_fkey
    foreign key (workout_log_id, profile_id)
    references public.workout_logs (id, profile_id)
    on delete cascade,
  constraint workout_sets_position_key unique (workout_log_id, master_exercise_id, set_number),
  constraint workout_sets_set_number_check check (set_number between 1 and 100),
  constraint workout_sets_set_kind_check check (
    set_kind in ('warmup', 'working', 'dropset', 'backoff', 'amrap')
  ),
  constraint workout_sets_weight_check check (weight_kg >= 0 and weight_kg <= 9999),
  constraint workout_sets_reps_check check (reps between 0 and 1000),
  constraint workout_sets_rpe_check check (rpe is null or rpe between 1 and 10),
  constraint workout_sets_rir_check check (
    reps_in_reserve is null or reps_in_reserve between 0 and 10
  ),
  constraint workout_sets_rest_check check (rest_seconds is null or rest_seconds >= 0)
);

comment on table public.workout_sets is
  'One performed set. profile_id is duplicated so RLS and exercise history do not join workout_logs on every row. The composite foreign key keeps it equal to the parent log.';
comment on column public.workout_sets.reps is
  'Supports hypertrophy work in the 8-15 range and higher, plus lighter warmup reps.';
comment on column public.workout_sets.tonnage_kg is
  'weight_kg * reps. Hypertrophy volume for working sets is sum(tonnage_kg) where set_kind = ''working''.';

create index workout_sets_profile_exercise_idx
  on public.workout_sets (profile_id, master_exercise_id, created_at desc);

create index workout_sets_exercise_idx
  on public.workout_sets (master_exercise_id);

create trigger workout_sets_set_updated_at
  before update on public.workout_sets
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- master_foods, master_supplements, and vitamin amounts
-- ---------------------------------------------------------------------------

create table public.master_foods (
  id bigint generated always as identity primary key,
  slug text not null,
  name text not null,
  brand text,
  serving_size numeric(8, 2) not null,
  serving_unit text not null,
  calories_kcal numeric(7, 2) not null,
  protein_g numeric(6, 2) not null,
  carbs_g numeric(6, 2) not null,
  fat_g numeric(6, 2) not null,
  fiber_g numeric(6, 2) not null default 0,
  sugar_g numeric(6, 2),
  sodium_mg numeric(8, 2),
  barcode text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint master_foods_slug_key unique (slug),
  constraint master_foods_serving_size_check check (serving_size > 0),
  constraint master_foods_calories_check check (calories_kcal >= 0),
  constraint master_foods_protein_check check (protein_g >= 0),
  constraint master_foods_carbs_check check (carbs_g >= 0),
  constraint master_foods_fat_check check (fat_g >= 0),
  constraint master_foods_fiber_check check (fiber_g >= 0),
  constraint master_foods_sugar_check check (sugar_g is null or sugar_g >= 0),
  constraint master_foods_sodium_check check (sodium_mg is null or sodium_mg >= 0)
);

comment on table public.master_foods is
  'Shared food dictionary. Macro columns are amounts per serving_size.';

create index master_foods_name_trgm_idx
  on public.master_foods
  using gin (name extensions.gin_trgm_ops);

create index master_foods_barcode_idx
  on public.master_foods (barcode)
  where barcode is not null;

create trigger master_foods_set_updated_at
  before update on public.master_foods
  for each row execute function private.set_updated_at();

create table public.master_supplements (
  id bigint generated always as identity primary key,
  slug text not null,
  name text not null,
  brand text,
  form text,
  serving_size numeric(8, 2) not null,
  serving_unit text not null,
  calories_kcal numeric(7, 2) not null default 0,
  protein_g numeric(6, 2) not null default 0,
  carbs_g numeric(6, 2) not null default 0,
  fat_g numeric(6, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint master_supplements_slug_key unique (slug),
  constraint master_supplements_serving_size_check check (serving_size > 0),
  constraint master_supplements_calories_check check (calories_kcal >= 0),
  constraint master_supplements_protein_check check (protein_g >= 0),
  constraint master_supplements_carbs_check check (carbs_g >= 0),
  constraint master_supplements_fat_check check (fat_g >= 0)
);

comment on table public.master_supplements is
  'Shared supplement dictionary. Vitamin and mineral amounts live in master_supplement_nutrients, one row per nutrient per serving.';

create index master_supplements_name_trgm_idx
  on public.master_supplements
  using gin (name extensions.gin_trgm_ops);

create trigger master_supplements_set_updated_at
  before update on public.master_supplements
  for each row execute function private.set_updated_at();

create table public.master_supplement_nutrients (
  id bigint generated always as identity primary key,
  supplement_id bigint not null references public.master_supplements (id) on delete cascade,
  nutrient_code text not null,
  amount numeric(12, 4) not null,
  unit text not null,
  created_at timestamptz not null default now(),
  constraint master_supplement_nutrients_identity_key unique (supplement_id, nutrient_code),
  constraint master_supplement_nutrients_amount_check check (amount >= 0),
  constraint master_supplement_nutrients_unit_check check (
    unit in ('g', 'mg', 'mcg', 'iu', 'ml')
  )
);

comment on column public.master_supplement_nutrients.nutrient_code is
  'Stable slug such as vitamin_d3, vitamin_b12, vitamin_c, magnesium, zinc, or iron.';

create index master_supplement_nutrients_code_idx
  on public.master_supplement_nutrients (nutrient_code);

-- ---------------------------------------------------------------------------
-- meal_logs and daily_supplements
-- ---------------------------------------------------------------------------

create table public.meal_logs (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  food_id bigint not null references public.master_foods (id) on delete restrict,
  eaten_on date not null,
  eaten_at timestamptz,
  meal_slot text not null default 'unspecified',
  servings numeric(6, 2) not null,
  calories_kcal numeric(8, 2) not null,
  protein_g numeric(7, 2) not null,
  carbs_g numeric(7, 2) not null,
  fat_g numeric(7, 2) not null,
  fiber_g numeric(7, 2) not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_logs_meal_slot_check check (
    meal_slot in ('breakfast', 'lunch', 'dinner', 'snack', 'unspecified')
  ),
  constraint meal_logs_servings_check check (servings > 0 and servings <= 100),
  constraint meal_logs_calories_check check (calories_kcal >= 0),
  constraint meal_logs_protein_check check (protein_g >= 0),
  constraint meal_logs_carbs_check check (carbs_g >= 0),
  constraint meal_logs_fat_check check (fat_g >= 0),
  constraint meal_logs_fiber_check check (fiber_g >= 0)
);

comment on table public.meal_logs is
  'A manual food entry. Macro columns are copied from master_foods * servings when the row is written.';

create index meal_logs_profile_eaten_idx
  on public.meal_logs (profile_id, eaten_on desc);

create index meal_logs_food_idx
  on public.meal_logs (food_id);

create trigger meal_logs_snapshot_nutrients
  before insert or update of food_id, servings on public.meal_logs
  for each row execute function private.snapshot_meal_nutrients();

create trigger meal_logs_set_updated_at
  before update on public.meal_logs
  for each row execute function private.set_updated_at();

create table public.daily_supplements (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  supplement_id bigint not null references public.master_supplements (id) on delete restrict,
  taken_on date not null,
  servings numeric(6, 2) not null default 1,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_supplements_once_per_day unique (profile_id, supplement_id, taken_on),
  constraint daily_supplements_servings_check check (servings > 0 and servings <= 100)
);

comment on table public.daily_supplements is
  'A manual supplement entry. One row per profile, supplement, and day. Servings scales the catalog nutrient amounts.';

create index daily_supplements_profile_taken_idx
  on public.daily_supplements (profile_id, taken_on desc);

create index daily_supplements_supplement_idx
  on public.daily_supplements (supplement_id);

create trigger daily_supplements_set_updated_at
  before update on public.daily_supplements
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Grants and row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.master_exercises enable row level security;
alter table public.workout_logs enable row level security;
alter table public.workout_sets enable row level security;
alter table public.master_foods enable row level security;
alter table public.master_supplements enable row level security;
alter table public.master_supplement_nutrients enable row level security;
alter table public.meal_logs enable row level security;
alter table public.daily_supplements enable row level security;

alter table public.profiles force row level security;
alter table public.master_exercises force row level security;
alter table public.workout_logs force row level security;
alter table public.workout_sets force row level security;
alter table public.master_foods force row level security;
alter table public.master_supplements force row level security;
alter table public.master_supplement_nutrients force row level security;
alter table public.meal_logs force row level security;
alter table public.daily_supplements force row level security;

revoke all on table
  public.profiles,
  public.master_exercises,
  public.workout_logs,
  public.workout_sets,
  public.master_foods,
  public.master_supplements,
  public.master_supplement_nutrients,
  public.meal_logs,
  public.daily_supplements
from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select on table
  public.master_exercises,
  public.master_foods,
  public.master_supplements,
  public.master_supplement_nutrients
to authenticated;
grant select, insert, update, delete on table
  public.workout_logs,
  public.workout_sets,
  public.meal_logs,
  public.daily_supplements
to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.master_exercises,
  public.workout_logs,
  public.workout_sets,
  public.master_foods,
  public.master_supplements,
  public.master_supplement_nutrients,
  public.meal_logs,
  public.daily_supplements
to service_role;

revoke all on sequence
  public.master_exercises_id_seq,
  public.workout_logs_id_seq,
  public.workout_sets_id_seq,
  public.master_foods_id_seq,
  public.master_supplements_id_seq,
  public.master_supplement_nutrients_id_seq,
  public.meal_logs_id_seq,
  public.daily_supplements_id_seq
from anon, authenticated;

grant usage, select on sequence
  public.workout_logs_id_seq,
  public.workout_sets_id_seq,
  public.meal_logs_id_seq,
  public.daily_supplements_id_seq
to authenticated;

grant usage, select on sequence
  public.master_exercises_id_seq,
  public.workout_logs_id_seq,
  public.workout_sets_id_seq,
  public.master_foods_id_seq,
  public.master_supplements_id_seq,
  public.master_supplement_nutrients_id_seq,
  public.meal_logs_id_seq,
  public.daily_supplements_id_seq
to service_role;

create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy master_exercises_select
  on public.master_exercises
  for select
  to authenticated
  using (true);

create policy master_foods_select
  on public.master_foods
  for select
  to authenticated
  using (true);

create policy master_supplements_select
  on public.master_supplements
  for select
  to authenticated
  using (true);

create policy master_supplement_nutrients_select
  on public.master_supplement_nutrients
  for select
  to authenticated
  using (true);

create policy workout_logs_select_own
  on public.workout_logs
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy workout_logs_insert_own
  on public.workout_logs
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy workout_logs_update_own
  on public.workout_logs
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy workout_logs_delete_own
  on public.workout_logs
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy workout_sets_select_own
  on public.workout_sets
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy workout_sets_insert_own
  on public.workout_sets
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy workout_sets_update_own
  on public.workout_sets
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy workout_sets_delete_own
  on public.workout_sets
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy meal_logs_select_own
  on public.meal_logs
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy meal_logs_insert_own
  on public.meal_logs
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy meal_logs_update_own
  on public.meal_logs
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy meal_logs_delete_own
  on public.meal_logs
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy daily_supplements_select_own
  on public.daily_supplements
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy daily_supplements_insert_own
  on public.daily_supplements
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy daily_supplements_update_own
  on public.daily_supplements
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy daily_supplements_delete_own
  on public.daily_supplements
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);
