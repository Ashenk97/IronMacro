-- Last-write-wins clock for every profile-owned table.
-- Inserts keep the column default. Updates stamp now() so a committed write
-- is newer than any offline copy that has not seen it yet.

alter table public.user_default_supplements
  add column if not exists updated_at timestamptz not null default now();

do $$
declare
  user_table text;
begin
  foreach user_table in array array[
    'profiles',
    'workout_logs',
    'workout_sets',
    'meal_logs',
    'daily_supplements',
    'user_recipes',
    'user_default_supplements',
    'user_stack_settings',
    'body_measurements',
    'grocery_lists',
    'grocery_list_items'
  ]
  loop
    if not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = user_table
        and column_name = 'updated_at'
    ) then
      execute format(
        'alter table public.%I add column updated_at timestamptz not null default now()',
        user_table
      );
    end if;

    if not exists (
      select 1
      from pg_trigger
      where tgname = user_table || '_set_updated_at'
        and tgrelid = format('public.%I', user_table)::regclass
        and not tgisinternal
    ) then
      execute format(
        'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
        user_table || '_set_updated_at',
        user_table
      );
    end if;
  end loop;
end $$;
