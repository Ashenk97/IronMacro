-- Unchecked defaults need a taken flag. A row used to mean "taken".
-- Existing rows stay taken. The nightly job inserts taken = false.

alter table public.daily_supplements
  add column taken boolean not null default true;

comment on table public.daily_supplements is
  'One row per profile, supplement, and day. taken is false when the day is opened with a default, and true once the user checks it off.';

comment on column public.daily_supplements.taken is
  'False keeps the default visible as an unchecked item. True means it was taken.';

create table public.user_default_supplements (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  supplement_id bigint not null references public.master_supplements (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint user_default_supplements_pkey primary key (profile_id, supplement_id)
);

comment on table public.user_default_supplements is
  'The supplements placed on each new day as unchecked daily_supplements rows.';

create table public.user_stack_settings (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);

comment on table public.user_stack_settings is
  'Present once the user has saved a default stack, including a stack with no supplements.';

create trigger user_stack_settings_set_updated_at
  before update on public.user_stack_settings
  for each row execute function private.set_updated_at();

-- Places one profile's saved defaults on a day without turning a check back off.
create or replace function private.initialize_daily_stack(target_profile uuid, target_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_profile is null or target_day is null then
    return;
  end if;

  insert into public.daily_supplements (profile_id, supplement_id, taken_on, servings, taken)
  select target_profile, stack.supplement_id, target_day, 1, false
  from public.user_default_supplements as stack
  where stack.profile_id = target_profile
  on conflict (profile_id, supplement_id, taken_on) do nothing;
end;
$$;

-- Hourly. A profile is filled during the first run of its local midnight hour,
-- so a +5:30 timezone is filled at 00:30 local rather than waiting a full day.
create or replace function private.initialize_due_daily_stacks()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile record;
  zone_name text;
begin
  for profile in
    select id, timezone
    from public.profiles
  loop
    if exists (select 1 from pg_timezone_names where name = profile.timezone) then
      zone_name := profile.timezone;
    else
      zone_name := 'UTC';
    end if;

    if extract(hour from timezone(zone_name, now())) = 0 then
      perform private.initialize_daily_stack(
        profile.id,
        (timezone(zone_name, now()))::date
      );
    end if;
  end loop;
end;
$$;

revoke all on function private.initialize_daily_stack(uuid, date) from public, anon, authenticated;
revoke all on function private.initialize_due_daily_stacks() from public, anon, authenticated;
grant execute on function private.initialize_daily_stack(uuid, date) to service_role;
grant execute on function private.initialize_due_daily_stacks() to service_role;

alter table public.user_default_supplements enable row level security;
alter table public.user_default_supplements force row level security;
alter table public.user_stack_settings enable row level security;
alter table public.user_stack_settings force row level security;

revoke all on table public.user_default_supplements, public.user_stack_settings from anon, authenticated;

grant select, insert, update, delete on table public.user_default_supplements to authenticated;
grant select, insert, update on table public.user_stack_settings to authenticated;
grant select, insert, update, delete on table public.user_default_supplements to service_role;
grant select, insert, update, delete on table public.user_stack_settings to service_role;

create policy user_default_supplements_select_own
  on public.user_default_supplements
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy user_default_supplements_insert_own
  on public.user_default_supplements
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy user_default_supplements_update_own
  on public.user_default_supplements
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy user_default_supplements_delete_own
  on public.user_default_supplements
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy user_stack_settings_select_own
  on public.user_stack_settings
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy user_stack_settings_insert_own
  on public.user_stack_settings
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy user_stack_settings_update_own
  on public.user_stack_settings
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

do $cron$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception
    when feature_not_supported or undefined_file or insufficient_privilege then
      raise notice 'pg_cron is not available in this database (%).', sqlerrm;
      return;
  end;

  if to_regnamespace('cron') is null then
    return;
  end if;

  if exists (
    select 1
    from cron.job
    where jobname = 'initialize-daily-supplement-stacks'
  ) then
    perform cron.unschedule('initialize-daily-supplement-stacks');
  end if;

  perform cron.schedule(
    'initialize-daily-supplement-stacks',
    '0 * * * *',
    'select private.initialize_due_daily_stacks()'
  );
end
$cron$;
