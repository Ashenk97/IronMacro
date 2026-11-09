-- Owner column is profiles.id and profile_id. Both store auth.users.id.
-- There is no user_id column. A row is visible or writable only when that
-- id equals auth.uid(). Catalog tables stay readable by every signed-in user.

alter table public.profiles enable row level security;
alter table public.workout_logs enable row level security;
alter table public.workout_sets enable row level security;
alter table public.meal_logs enable row level security;
alter table public.daily_supplements enable row level security;
alter table public.user_recipes enable row level security;
alter table public.master_exercises enable row level security;
alter table public.master_foods enable row level security;

alter table public.profiles force row level security;
alter table public.workout_logs force row level security;
alter table public.workout_sets force row level security;
alter table public.meal_logs force row level security;
alter table public.daily_supplements force row level security;
alter table public.user_recipes force row level security;
alter table public.master_exercises force row level security;
alter table public.master_foods force row level security;

revoke all on table
  public.profiles,
  public.workout_logs,
  public.workout_sets,
  public.meal_logs,
  public.daily_supplements,
  public.user_recipes,
  public.master_exercises,
  public.master_foods
from public, anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table
  public.workout_logs,
  public.workout_sets,
  public.meal_logs,
  public.daily_supplements,
  public.user_recipes
to authenticated;
grant select on table public.master_exercises, public.master_foods to authenticated;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;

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

-- Profile rows are removed by the auth.users cascade, so authenticated has
-- no DELETE grant. The policy still refuses a delete of anyone else's row
-- if that grant is added later.
create policy profiles_delete_own
  on public.profiles
  for delete
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists workout_logs_select_own on public.workout_logs;
drop policy if exists workout_logs_insert_own on public.workout_logs;
drop policy if exists workout_logs_update_own on public.workout_logs;
drop policy if exists workout_logs_delete_own on public.workout_logs;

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

drop policy if exists workout_sets_select_own on public.workout_sets;
drop policy if exists workout_sets_insert_own on public.workout_sets;
drop policy if exists workout_sets_update_own on public.workout_sets;
drop policy if exists workout_sets_delete_own on public.workout_sets;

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

drop policy if exists meal_logs_select_own on public.meal_logs;
drop policy if exists meal_logs_insert_own on public.meal_logs;
drop policy if exists meal_logs_update_own on public.meal_logs;
drop policy if exists meal_logs_delete_own on public.meal_logs;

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

drop policy if exists daily_supplements_select_own on public.daily_supplements;
drop policy if exists daily_supplements_insert_own on public.daily_supplements;
drop policy if exists daily_supplements_update_own on public.daily_supplements;
drop policy if exists daily_supplements_delete_own on public.daily_supplements;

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

drop policy if exists user_recipes_select_own on public.user_recipes;
drop policy if exists user_recipes_insert_own on public.user_recipes;
drop policy if exists user_recipes_update_own on public.user_recipes;
drop policy if exists user_recipes_delete_own on public.user_recipes;

create policy user_recipes_select_own
  on public.user_recipes
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy user_recipes_insert_own
  on public.user_recipes
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy user_recipes_update_own
  on public.user_recipes
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy user_recipes_delete_own
  on public.user_recipes
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

drop policy if exists master_exercises_select on public.master_exercises;
drop policy if exists master_foods_select on public.master_foods;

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
