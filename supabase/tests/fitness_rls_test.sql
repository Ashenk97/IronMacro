begin;
select plan(68);

select ok(
  not has_table_privilege('anon', 'public.profiles', 'select,insert,update,delete'),
  'anon holds no privileges on profiles'
);
select ok(
  not has_table_privilege('anon', 'public.master_exercises', 'select,insert,update,delete'),
  'anon holds no privileges on master_exercises'
);
select ok(
  not has_table_privilege('anon', 'public.master_foods', 'select,insert,update,delete'),
  'anon holds no privileges on master_foods'
);
select ok(
  not has_table_privilege('anon', 'public.master_supplements', 'select,insert,update,delete'),
  'anon holds no privileges on master_supplements'
);
select ok(
  not has_table_privilege('anon', 'public.master_supplement_nutrients', 'select,insert,update,delete'),
  'anon holds no privileges on master_supplement_nutrients'
);
select ok(
  not has_table_privilege('anon', 'public.workout_logs', 'select,insert,update,delete'),
  'anon holds no privileges on workout_logs'
);
select ok(
  not has_table_privilege('anon', 'public.workout_sets', 'select,insert,update,delete'),
  'anon holds no privileges on workout_sets'
);
select ok(
  not has_table_privilege('anon', 'public.meal_logs', 'select,insert,update,delete'),
  'anon holds no privileges on meal_logs'
);
select ok(
  not has_table_privilege('anon', 'public.daily_supplements', 'select,insert,update,delete'),
  'anon holds no privileges on daily_supplements'
);
select ok(
  not has_table_privilege('anon', 'public.user_default_supplements', 'select,insert,update,delete'),
  'anon holds no privileges on user_default_supplements'
);
select ok(
  not has_table_privilege('anon', 'public.user_stack_settings', 'select,insert,update,delete'),
  'anon holds no privileges on user_stack_settings'
);
select ok(
  not has_table_privilege('anon', 'public.user_recipes', 'select,insert,update,delete'),
  'anon holds no privileges on user_recipes'
);
select ok(
  not has_table_privilege('anon', 'public.body_measurements', 'select,insert,update,delete'),
  'anon holds no privileges on body_measurements'
);
select ok(
  not has_table_privilege('anon', 'public.grocery_lists', 'select,insert,update,delete'),
  'anon holds no privileges on grocery_lists'
);
select ok(
  not has_table_privilege('anon', 'public.grocery_list_items', 'select,insert,update,delete'),
  'anon holds no privileges on grocery_list_items'
);

select ok(
  has_table_privilege('authenticated', 'public.profiles', 'select,insert,update')
  and not has_table_privilege('authenticated', 'public.profiles', 'delete'),
  'authenticated can read and edit a profile, not delete it'
);
select ok(
  has_table_privilege('authenticated', 'public.master_exercises', 'select')
  and not has_table_privilege('authenticated', 'public.master_exercises', 'insert,update,delete'),
  'authenticated can only read master_exercises'
);
select ok(
  has_table_privilege('authenticated', 'public.master_foods', 'select')
  and not has_table_privilege('authenticated', 'public.master_foods', 'insert,update,delete'),
  'authenticated can only read master_foods'
);
select ok(
  has_table_privilege('authenticated', 'public.master_supplements', 'select')
  and not has_table_privilege('authenticated', 'public.master_supplements', 'insert,update,delete'),
  'authenticated can only read master_supplements'
);
select ok(
  has_table_privilege('authenticated', 'public.master_supplement_nutrients', 'select')
  and not has_table_privilege('authenticated', 'public.master_supplement_nutrients', 'insert,update,delete'),
  'authenticated can only read master_supplement_nutrients'
);
select ok(
  has_table_privilege('authenticated', 'public.workout_logs', 'select,insert,update,delete'),
  'authenticated can manage workout_logs'
);
select ok(
  has_table_privilege('authenticated', 'public.workout_sets', 'select,insert,update,delete'),
  'authenticated can manage workout_sets'
);
select ok(
  has_table_privilege('authenticated', 'public.meal_logs', 'select,insert,update,delete'),
  'authenticated can manage meal_logs'
);
select ok(
  has_table_privilege('authenticated', 'public.daily_supplements', 'select,insert,update,delete'),
  'authenticated can manage daily_supplements'
);
select ok(
  has_table_privilege('authenticated', 'public.user_default_supplements', 'select,insert,update,delete'),
  'authenticated can manage user_default_supplements'
);
select ok(
  has_table_privilege('authenticated', 'public.user_stack_settings', 'select,insert,update')
  and not has_table_privilege('authenticated', 'public.user_stack_settings', 'delete'),
  'authenticated can save stack settings, not delete them'
);
select ok(
  has_table_privilege('authenticated', 'public.user_recipes', 'select,insert,update,delete'),
  'authenticated can manage user_recipes'
);
select ok(
  has_table_privilege('authenticated', 'public.body_measurements', 'select,insert,update,delete'),
  'authenticated can manage body_measurements'
);
select ok(
  has_table_privilege('authenticated', 'public.grocery_lists', 'select,insert,update,delete'),
  'authenticated can manage grocery_lists'
);
select ok(
  has_table_privilege('authenticated', 'public.grocery_list_items', 'select,insert,update,delete'),
  'authenticated can manage grocery_list_items'
);

insert into auth.users (id, email, raw_user_meta_data)
values
  (
    '11111111-1111-1111-1111-111111111111',
    'owner@example.com',
    '{"full_name":"Alex"}'::jsonb
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'other@example.com',
    '{}'::jsonb
  );

insert into public.master_exercises (slug, name, mechanic, primary_muscles)
values ('back-squat', 'Back Squat', 'compound', array['quadriceps']);

insert into public.master_foods (
  slug, name, serving_size, serving_unit, calories_kcal, protein_g, carbs_g, fat_g, fiber_g
) values
  ('oats', 'Oats', 40, 'g', 150, 5, 27, 3, 4),
  ('whole-milk', 'Whole milk', 100, 'g', 61, 3.2, 4.8, 3.3, 0);

insert into public.master_supplements (slug, name, serving_size, serving_unit)
values ('vitamin-d', 'Vitamin D', 1, 'softgel');

insert into public.master_supplement_nutrients (supplement_id, nutrient_code, amount, unit)
values (
  (select id from public.master_supplements where slug = 'vitamin-d'),
  'vitamin_d3',
  25,
  'mcg'
);

insert into public.user_default_supplements (profile_id, supplement_id)
values (
  '11111111-1111-1111-1111-111111111111',
  (select id from public.master_supplements where slug = 'vitamin-d')
);

select private.initialize_daily_stack(
  '11111111-1111-1111-1111-111111111111',
  '2026-11-10'
);

select results_eq(
  $$select taken::text
    from public.daily_supplements
    where profile_id = '11111111-1111-1111-1111-111111111111'
      and taken_on = '2026-11-10'$$,
  array['false'],
  'initialization adds the default stack as an unchecked row'
);

update public.daily_supplements
set taken = true
where profile_id = '11111111-1111-1111-1111-111111111111'
  and taken_on = '2026-11-10';

select private.initialize_daily_stack(
  '11111111-1111-1111-1111-111111111111',
  '2026-11-10'
);

select results_eq(
  $$select taken::text
    from public.daily_supplements
    where taken_on = '2026-11-10'$$,
  array['true'],
  'a later initialization leaves a checked supplement checked'
);

set local role anon;
select throws_ok(
  $$select * from public.profiles$$,
  '42501',
  null,
  'anon cannot read profiles'
);
select throws_ok(
  $$insert into public.profiles (id) values ('11111111-1111-1111-1111-111111111111')$$,
  '42501',
  null,
  'anon cannot create a profile'
);
select throws_ok(
  $$update public.profiles set display_name = 'anon'$$,
  '42501',
  null,
  'anon cannot update profiles'
);
select throws_ok(
  $$delete from public.profiles$$,
  '42501',
  null,
  'anon cannot delete profiles'
);
select throws_ok(
  $$select * from public.master_exercises$$,
  '42501',
  null,
  'anon cannot read the exercise dictionary'
);
select throws_ok(
  $$insert into public.master_exercises (slug, name) values ('hack', 'Hack')$$,
  '42501',
  null,
  'anon cannot insert an exercise'
);

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select throws_ok(
  $$select private.initialize_due_daily_stacks()$$,
  '42501',
  null,
  'authenticated cannot run the nightly stack job'
);

select results_eq(
  $$select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  array['Alex'],
  'signup copies the display name onto the owner profile'
);
select results_eq(
  $$update public.profiles
    set display_name = 'Alex Updated', preferences = '{"theme":"dark"}'::jsonb
    where id = '11111111-1111-1111-1111-111111111111'
    returning display_name$$,
  array['Alex Updated'],
  'the owner updates their own profile'
);
select throws_ok(
  $$update public.profiles
    set id = '22222222-2222-2222-2222-222222222222'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'the owner cannot reassign their profile id'
);
select throws_ok(
  $$delete from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'the owner cannot delete their profile directly'
);

select results_eq(
  $$select name from public.master_exercises where slug = 'back-squat'$$,
  array['Back Squat'],
  'authenticated reads the exercise dictionary'
);
select throws_ok(
  $$insert into public.master_exercises (slug, name) values ('hack', 'Hack')$$,
  '42501',
  null,
  'authenticated cannot insert an exercise'
);
select results_eq(
  $$select name from public.master_foods where slug = 'oats'$$,
  array['Oats'],
  'authenticated reads the food dictionary'
);
select results_eq(
  $$select nutrient_code from public.master_supplement_nutrients$$,
  array['vitamin_d3'],
  'authenticated reads vitamin amounts'
);

select results_eq(
  $$insert into public.workout_logs (profile_id, performed_on, title)
    values ('11111111-1111-1111-1111-111111111111', '2026-11-09', 'Legs')
    returning title$$,
  array['Legs'],
  'the owner creates a workout log'
);

do $cfg$
begin
  perform set_config(
    'test.workout_log_id',
    (
      select id::text
      from public.workout_logs
      where profile_id = '11111111-1111-1111-1111-111111111111'
    ),
    true
  );
end
$cfg$;

select results_eq(
  $$insert into public.workout_sets (
      profile_id, workout_log_id, master_exercise_id, set_number, weight_kg, reps
    ) values (
      '11111111-1111-1111-1111-111111111111',
      current_setting('test.workout_log_id')::bigint,
      (select id from public.master_exercises where slug = 'back-squat'),
      16,
      80,
      20
    )
    returning reps::integer$$,
  array[20],
  'a set can record 20 reps, above the 8-15 hypertrophy target'
);
select results_eq(
  $$select tonnage_kg::integer
    from public.workout_sets
    where profile_id = '11111111-1111-1111-1111-111111111111'$$,
  array[1600],
  'tonnage is weight times reps'
);

select results_eq(
  $$insert into public.meal_logs (profile_id, food_id, eaten_on, meal_slot, servings)
    values (
      '11111111-1111-1111-1111-111111111111',
      (select id from public.master_foods where slug = 'oats'),
      '2026-11-09',
      'breakfast',
      2
    )
    returning calories_kcal::integer$$,
  array[300],
  'a meal log snapshots calories as servings times the food dictionary'
);

select results_eq(
  $$insert into public.daily_supplements (profile_id, supplement_id, taken_on, servings)
    values (
      '11111111-1111-1111-1111-111111111111',
      (select id from public.master_supplements where slug = 'vitamin-d'),
      '2026-11-09',
      1
    )
    returning servings::integer$$,
  array[1],
  'the owner logs a supplement for the day'
);
select throws_ok(
  $$insert into public.daily_supplements (profile_id, supplement_id, taken_on)
    values (
      '11111111-1111-1111-1111-111111111111',
      (select id from public.master_supplements where slug = 'vitamin-d'),
      '2026-11-09'
    )$$,
  '23505',
  null,
  'the same supplement cannot be logged twice on one day'
);

select results_eq(
  $$insert into public.user_recipes (profile_id, name, portions, ingredients)
    values (
      '11111111-1111-1111-1111-111111111111',
      'Overnight oats',
      2,
      jsonb_build_array(
        jsonb_build_object(
          'food_id', (select id from public.master_foods where slug = 'oats'),
          'amount', 20,
          'unit', 'g'
        ),
        jsonb_build_object(
          'food_id', (select id from public.master_foods where slug = 'whole-milk'),
          'amount', 200,
          'unit', 'ml'
        )
      )
    )
    returning calories_kcal::text || ',' || protein_g::text || ',' || carbs_g::text || ',' || fat_g::text$$,
  array['200.66,9.09,23.39,8.30'],
  'a recipe stores the sum of fractional catalog servings'
);

set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select is_empty(
  $$select id from public.profiles$$,
  'another user reads no profiles'
);
select is_empty(
  $$update public.profiles set display_name = 'stolen' returning display_name$$,
  'another user updates no profiles'
);
select is_empty(
  $$select id from public.workout_logs$$,
  'another user reads no workout logs'
);
select is_empty(
  $$select id from public.workout_sets$$,
  'another user reads no workout sets'
);
select throws_ok(
  $$insert into public.workout_sets (
      profile_id, workout_log_id, master_exercise_id, set_number, weight_kg, reps
    ) values (
      '11111111-1111-1111-1111-111111111111',
      current_setting('test.workout_log_id')::bigint,
      (select id from public.master_exercises where slug = 'back-squat'),
      2,
      100,
      10
    )$$,
  '42501',
  null,
  'another user cannot log a set as the owner'
);
select throws_ok(
  $$insert into public.workout_sets (
      profile_id, workout_log_id, master_exercise_id, set_number, weight_kg, reps
    ) values (
      '22222222-2222-2222-2222-222222222222',
      current_setting('test.workout_log_id')::bigint,
      (select id from public.master_exercises where slug = 'back-squat'),
      2,
      40,
      12
    )$$,
  '23503',
  null,
  'another user cannot attach a set to a workout they do not own'
);
select is_empty(
  $$update public.workout_sets set reps = 1 returning reps$$,
  'another user updates no sets'
);
select is_empty(
  $$select id from public.meal_logs$$,
  'another user reads no meal logs'
);
select throws_ok(
  $$insert into public.meal_logs (profile_id, food_id, eaten_on, servings)
    values (
      '11111111-1111-1111-1111-111111111111',
      (select id from public.master_foods where slug = 'oats'),
      '2026-11-09',
      1
    )$$,
  '42501',
  null,
  'another user cannot create a meal for the owner'
);
select is_empty(
  $$select id from public.daily_supplements$$,
  'another user reads no supplement logs'
);
select is_empty(
  $$select id from public.user_recipes$$,
  'another user reads no recipes'
);
select throws_ok(
  $$insert into public.user_recipes (profile_id, name, ingredients)
    values (
      '11111111-1111-1111-1111-111111111111',
      'Stolen',
      jsonb_build_array(
        jsonb_build_object(
          'food_id', (select id from public.master_foods where slug = 'oats'),
          'amount', 40,
          'unit', 'g'
        )
      )
    )$$,
  '42501',
  null,
  'another user cannot save a recipe for the owner'
);

set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select results_eq(
  $$select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  array['Alex Updated'],
  'the denied profile update left the owner row intact'
);
select results_eq(
  $$select reps::integer
    from public.workout_sets
    where profile_id = '11111111-1111-1111-1111-111111111111'$$,
  array[20],
  'the denied set update left the owner set intact'
);

select * from finish();
rollback;
