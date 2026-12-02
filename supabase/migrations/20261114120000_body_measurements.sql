-- Granular body composition check-ins. One row per profile per day.
-- bodyweight is kilograms. Circumference columns are centimeters. body_fat_pct is 0–100.

create table public.body_measurements (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  measured_on date not null,
  bodyweight numeric(5, 2),
  body_fat_pct numeric(4, 1),
  neck numeric(5, 1),
  shoulders numeric(5, 1),
  chest numeric(5, 1),
  waist numeric(5, 1),
  left_arm numeric(5, 1),
  right_arm numeric(5, 1),
  left_thigh numeric(5, 1),
  right_thigh numeric(5, 1),
  left_calf numeric(5, 1),
  right_calf numeric(5, 1),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint body_measurements_once_per_day unique (profile_id, measured_on),
  constraint body_measurements_bodyweight_check check (
    bodyweight is null or (bodyweight > 0 and bodyweight < 500)
  ),
  constraint body_measurements_body_fat_check check (
    body_fat_pct is null or (body_fat_pct >= 0 and body_fat_pct <= 100)
  ),
  constraint body_measurements_neck_check check (
    neck is null or (neck > 0 and neck < 200)
  ),
  constraint body_measurements_shoulders_check check (
    shoulders is null or (shoulders > 0 and shoulders < 300)
  ),
  constraint body_measurements_chest_check check (
    chest is null or (chest > 0 and chest < 300)
  ),
  constraint body_measurements_waist_check check (
    waist is null or (waist > 0 and waist < 300)
  ),
  constraint body_measurements_left_arm_check check (
    left_arm is null or (left_arm > 0 and left_arm < 200)
  ),
  constraint body_measurements_right_arm_check check (
    right_arm is null or (right_arm > 0 and right_arm < 200)
  ),
  constraint body_measurements_left_thigh_check check (
    left_thigh is null or (left_thigh > 0 and left_thigh < 200)
  ),
  constraint body_measurements_right_thigh_check check (
    right_thigh is null or (right_thigh > 0 and right_thigh < 200)
  ),
  constraint body_measurements_left_calf_check check (
    left_calf is null or (left_calf > 0 and left_calf < 200)
  ),
  constraint body_measurements_right_calf_check check (
    right_calf is null or (right_calf > 0 and right_calf < 200)
  ),
  constraint body_measurements_has_value_check check (
    bodyweight is not null
    or body_fat_pct is not null
    or neck is not null
    or shoulders is not null
    or chest is not null
    or waist is not null
    or left_arm is not null
    or right_arm is not null
    or left_thigh is not null
    or right_thigh is not null
    or left_calf is not null
    or right_calf is not null
  )
);

comment on table public.body_measurements is
  'Daily body composition check-in. bodyweight is kg; girths are cm; body_fat_pct is 0–100.';

comment on column public.body_measurements.bodyweight is
  'Scale weight in kilograms for the measured day.';

comment on column public.body_measurements.body_fat_pct is
  'Body fat percentage on a 0–100 scale.';

comment on column public.body_measurements.shoulders is
  'Shoulder circumference in centimeters (used for shoulder-to-waist ratio).';

comment on column public.body_measurements.chest is
  'Chest circumference in centimeters (used for chest-to-waist ratio).';

comment on column public.body_measurements.waist is
  'Waist circumference in centimeters (denominator for aesthetic ratios).';

create index body_measurements_profile_measured_idx
  on public.body_measurements (profile_id, measured_on desc);

create trigger body_measurements_set_updated_at
  before update on public.body_measurements
  for each row execute function private.set_updated_at();

alter table public.body_measurements enable row level security;
alter table public.body_measurements force row level security;

revoke all on table public.body_measurements from public, anon;

grant select, insert, update, delete on table public.body_measurements to authenticated;

create policy body_measurements_select_own
  on public.body_measurements
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy body_measurements_insert_own
  on public.body_measurements
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy body_measurements_update_own
  on public.body_measurements
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy body_measurements_delete_own
  on public.body_measurements
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);
