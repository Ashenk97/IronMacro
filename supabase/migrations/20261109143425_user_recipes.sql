-- A user recipe is one reusable row: the ingredient list plus the macros
-- aggregated from fractional catalog servings at the moment it is saved.

create or replace function private.snapshot_recipe_nutrients()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  element record;
  item jsonb;
  food public.master_foods%rowtype;
  amount numeric;
  unit text;
  food_unit text;
  density numeric;
  grams numeric;
  basis numeric;
  fraction numeric;
  line_calories numeric;
  line_protein numeric;
  line_carbs numeric;
  line_fat numeric;
  line_fiber numeric;
  total_calories numeric := 0;
  total_protein numeric := 0;
  total_carbs numeric := 0;
  total_fat numeric := 0;
  total_fiber numeric := 0;
  normalized jsonb := '[]'::jsonb;
begin
  new.name := btrim(new.name);
  if new.portions is null or new.portions <= 0 or new.portions > 100 then
    raise exception 'Recipe portions must be greater than 0 and at most 100'
      using errcode = '23514';
  end if;

  if new.ingredients is null
    or jsonb_typeof(new.ingredients) <> 'array'
    or jsonb_array_length(new.ingredients) < 1
    or jsonb_array_length(new.ingredients) > 30 then
    raise exception 'A recipe needs between 1 and 30 ingredients'
      using errcode = '23514';
  end if;

  for element in
    select value from jsonb_array_elements(new.ingredients) as ingredient(value)
  loop
    item := element.value;
    begin
      amount := (item ->> 'amount')::numeric;
    exception
      when invalid_text_representation then
        raise exception 'Each ingredient needs a gram or milliliter amount'
          using errcode = '23514';
    end;
    unit := lower(btrim(coalesce(item ->> 'unit', '')));
    if unit in ('gram', 'grams') then
      unit := 'g';
    elsif unit in ('milliliter', 'milliliters') then
      unit := 'ml';
    end if;

    if unit not in ('g', 'ml') or amount is null or amount <= 0 or amount > 100000 then
      raise exception 'Each ingredient needs a gram or milliliter amount'
        using errcode = '23514';
    end if;

    select *
      into food
    from public.master_foods
    where id = (item ->> 'food_id')::bigint;

    if not found then
      raise exception 'master food % does not exist', coalesce(item ->> 'food_id', '')
        using errcode = 'foreign_key_violation';
    end if;

    food_unit := lower(btrim(food.serving_unit));
    if food_unit in ('gram', 'grams') then
      food_unit := 'g';
    elsif food_unit in ('milliliter', 'milliliters') then
      food_unit := 'ml';
    end if;

    -- Same densities the recipe builder uses when a gram catalog row is measured in ml.
    density := case
      when food.name ~* '\mmilk\M' then 1.03
      when food.name ~* '\mhoney\M' then 1.42
      else null
    end;

    if food.serving_size <= 0 then
      raise exception 'Cannot scale %', food.name
        using errcode = '23514';
    elsif food_unit = unit then
      fraction := amount / food.serving_size;
    elsif density is null or density <= 0 or food_unit not in ('g', 'ml') then
      raise exception 'Cannot convert % from % into the catalog serving', food.name, unit
        using errcode = '23514';
    else
      grams := case when unit = 'ml' then amount * density else amount end;
      basis := case when food_unit = 'g' then food.serving_size else food.serving_size * density end;
      if basis <= 0 then
        raise exception 'Cannot convert %', food.name
          using errcode = '23514';
      end if;
      fraction := grams / basis;
    end if;

    line_calories := round(food.calories_kcal * fraction, 2);
    line_protein := round(food.protein_g * fraction, 2);
    line_carbs := round(food.carbs_g * fraction, 2);
    line_fat := round(food.fat_g * fraction, 2);
    line_fiber := round(food.fiber_g * fraction, 2);
    total_calories := total_calories + line_calories;
    total_protein := total_protein + line_protein;
    total_carbs := total_carbs + line_carbs;
    total_fat := total_fat + line_fat;
    total_fiber := total_fiber + line_fiber;

    normalized := normalized || jsonb_build_array(
      jsonb_build_object(
        'food_id', food.id,
        'name', food.name,
        'amount', amount,
        'unit', unit,
        'servings', round(fraction, 4)
      )
    );
  end loop;

  new.ingredients := normalized;
  new.calories_kcal := round(total_calories, 2);
  new.protein_g := round(total_protein, 2);
  new.carbs_g := round(total_carbs, 2);
  new.fat_g := round(total_fat, 2);
  new.fiber_g := round(total_fiber, 2);
  return new;
end;
$$;

revoke all on function private.snapshot_recipe_nutrients() from public, anon, authenticated;
grant execute on function private.snapshot_recipe_nutrients() to authenticated, service_role;

create table public.user_recipes (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  portions numeric(6, 2) not null default 1,
  ingredients jsonb not null,
  calories_kcal numeric(8, 2) not null,
  protein_g numeric(7, 2) not null,
  carbs_g numeric(7, 2) not null,
  fat_g numeric(7, 2) not null,
  fiber_g numeric(7, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_recipes_name_check check (char_length(name) between 1 and 80),
  constraint user_recipes_portions_check check (portions > 0 and portions <= 100),
  constraint user_recipes_ingredients_check check (
    jsonb_typeof(ingredients) = 'array'
    and jsonb_array_length(ingredients) between 1 and 30
  ),
  constraint user_recipes_calories_check check (calories_kcal >= 0),
  constraint user_recipes_protein_check check (protein_g >= 0),
  constraint user_recipes_carbs_check check (carbs_g >= 0),
  constraint user_recipes_fat_check check (fat_g >= 0),
  constraint user_recipes_fiber_check check (fiber_g >= 0)
);

comment on table public.user_recipes is
  'One reusable recipe. Ingredient amounts are grams or milliliters. Macro columns are the sum of fractional master_foods servings, snapshotted when the row is written.';

comment on column public.user_recipes.ingredients is
  'Array of {food_id, name, amount, unit, servings}. servings is the fractional catalog serving for that amount.';

comment on column public.user_recipes.portions is
  'How many portions the aggregated macros cover. One portion is the stored totals divided by this number.';

create index user_recipes_profile_created_idx
  on public.user_recipes (profile_id, created_at desc);

create trigger user_recipes_snapshot_nutrients
  before insert or update of name, portions, ingredients on public.user_recipes
  for each row execute function private.snapshot_recipe_nutrients();

create trigger user_recipes_set_updated_at
  before update on public.user_recipes
  for each row execute function private.set_updated_at();

alter table public.user_recipes enable row level security;
alter table public.user_recipes force row level security;

revoke all on table public.user_recipes from anon, authenticated;
grant select, insert, update, delete on table public.user_recipes to authenticated;
grant select, insert, update, delete on table public.user_recipes to service_role;

revoke all on sequence public.user_recipes_id_seq from anon, authenticated;
grant usage, select on sequence public.user_recipes_id_seq to authenticated, service_role;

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
