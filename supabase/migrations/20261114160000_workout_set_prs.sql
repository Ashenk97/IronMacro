-- Personal record flags evaluated when a workout_sets row is written.

alter table public.workout_sets
  add column is_pr boolean not null default false;

alter table public.workout_sets
  add column pr_type text;

alter table public.workout_sets
  add constraint workout_sets_pr_type_check check (
    pr_type is null
    or pr_type in ('weight', 'reps', 'volume', 'e1rm')
  );

comment on column public.workout_sets.is_pr is
  'True when this set strictly beats prior history for the same exercise in at least one PR category.';

comment on column public.workout_sets.pr_type is
  'Primary PR tag: weight, reps, volume, or e1rm. Null when is_pr is false.';

create or replace function private.evaluate_workout_set_pr()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  best_weight numeric := 0;
  best_reps_at_weight integer := 0;
  best_volume numeric := 0;
  best_e1rm numeric := 0;
  candidate_volume numeric;
  candidate_e1rm numeric;
  hit_weight boolean := false;
  hit_reps boolean := false;
  hit_volume boolean := false;
  hit_e1rm boolean := false;
begin
  if new.reps is null or new.reps <= 0 or new.weight_kg is null or new.weight_kg < 0 then
    new.is_pr := false;
    new.pr_type := null;
    return new;
  end if;

  select
    coalesce(max(weight_kg), 0),
    coalesce(max(weight_kg * reps), 0),
    coalesce(
      max(
        case
          when reps = 1 then weight_kg
          else weight_kg * (1 + reps::numeric / 30)
        end
      ),
      0
    )
  into best_weight, best_volume, best_e1rm
  from public.workout_sets
  where profile_id = new.profile_id
    and master_exercise_id = new.master_exercise_id
    and (tg_op = 'INSERT' or id is distinct from new.id);

  select coalesce(max(reps), 0)
  into best_reps_at_weight
  from public.workout_sets
  where profile_id = new.profile_id
    and master_exercise_id = new.master_exercise_id
    and weight_kg = new.weight_kg
    and (tg_op = 'INSERT' or id is distinct from new.id);

  candidate_volume := new.weight_kg * new.reps;
  candidate_e1rm := case
    when new.reps = 1 then new.weight_kg
    else new.weight_kg * (1 + new.reps::numeric / 30)
  end;

  hit_weight := new.weight_kg > best_weight;
  hit_reps := new.reps > best_reps_at_weight;
  hit_volume := candidate_volume > best_volume;
  hit_e1rm := candidate_e1rm > best_e1rm;

  if hit_weight then
    new.is_pr := true;
    new.pr_type := 'weight';
  elsif hit_e1rm then
    new.is_pr := true;
    new.pr_type := 'e1rm';
  elsif hit_volume then
    new.is_pr := true;
    new.pr_type := 'volume';
  elsif hit_reps then
    new.is_pr := true;
    new.pr_type := 'reps';
  else
    new.is_pr := false;
    new.pr_type := null;
  end if;

  return new;
end;
$$;

revoke all on function private.evaluate_workout_set_pr() from public, anon, authenticated;
grant execute on function private.evaluate_workout_set_pr() to authenticated, service_role;

drop trigger if exists workout_sets_evaluate_pr on public.workout_sets;

create trigger workout_sets_evaluate_pr
  before insert or update of weight_kg, reps, master_exercise_id, profile_id
  on public.workout_sets
  for each row execute function private.evaluate_workout_set_pr();
