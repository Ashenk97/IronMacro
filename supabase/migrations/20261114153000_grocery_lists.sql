-- Smart grocery lists: plan on desktop, check off on phone via realtime.

create table public.grocery_lists (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Weekly groceries',
  week_start date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grocery_lists_title_check check (char_length(title) between 1 and 80)
);

comment on table public.grocery_lists is
  'One shopping list per planning session. Items live in grocery_list_items for realtime check-offs.';

create index grocery_lists_profile_updated_idx
  on public.grocery_lists (profile_id, updated_at desc);

create trigger grocery_lists_set_updated_at
  before update on public.grocery_lists
  for each row execute function private.set_updated_at();

create table public.grocery_list_items (
  id bigint generated always as identity primary key,
  list_id bigint not null references public.grocery_lists (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  food_id bigint references public.master_foods (id) on delete set null,
  name text not null,
  aisle text not null,
  quantity_metric numeric(12, 3) not null,
  metric_unit text not null,
  pantry_metric numeric(12, 3) not null default 0,
  display_quantity text not null,
  checked boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grocery_list_items_name_check check (char_length(name) between 1 and 120),
  constraint grocery_list_items_aisle_check check (
    aisle in ('Produce', 'Dairy', 'Dry Goods', 'Proteins')
  ),
  constraint grocery_list_items_metric_unit_check check (metric_unit in ('g', 'l')),
  constraint grocery_list_items_quantity_check check (quantity_metric >= 0),
  constraint grocery_list_items_pantry_check check (pantry_metric >= 0)
);

comment on table public.grocery_list_items is
  'Aisle-grouped shopping rows. quantity_metric is grams or liters after pantry deduction.';

comment on column public.grocery_list_items.checked is
  'Toggled in the supermarket; synced live across desktop and phone.';

create index grocery_list_items_list_aisle_idx
  on public.grocery_list_items (list_id, aisle, sort_order, id);

create index grocery_list_items_profile_idx
  on public.grocery_list_items (profile_id, list_id);

create trigger grocery_list_items_set_updated_at
  before update on public.grocery_list_items
  for each row execute function private.set_updated_at();

alter table public.grocery_lists enable row level security;
alter table public.grocery_list_items enable row level security;
alter table public.grocery_lists force row level security;
alter table public.grocery_list_items force row level security;

revoke all on table public.grocery_lists, public.grocery_list_items from public, anon;

grant select, insert, update, delete on table public.grocery_lists to authenticated;
grant select, insert, update, delete on table public.grocery_list_items to authenticated;

grant usage, select on sequence public.grocery_lists_id_seq to authenticated;
grant usage, select on sequence public.grocery_list_items_id_seq to authenticated;

create policy grocery_lists_select_own
  on public.grocery_lists
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy grocery_lists_insert_own
  on public.grocery_lists
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy grocery_lists_update_own
  on public.grocery_lists
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy grocery_lists_delete_own
  on public.grocery_lists
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy grocery_list_items_select_own
  on public.grocery_list_items
  for select
  to authenticated
  using ((select auth.uid()) = profile_id);

create policy grocery_list_items_insert_own
  on public.grocery_list_items
  for insert
  to authenticated
  with check ((select auth.uid()) = profile_id);

create policy grocery_list_items_update_own
  on public.grocery_list_items
  for update
  to authenticated
  using ((select auth.uid()) = profile_id)
  with check ((select auth.uid()) = profile_id);

create policy grocery_list_items_delete_own
  on public.grocery_list_items
  for delete
  to authenticated
  using ((select auth.uid()) = profile_id);

-- Live check-offs between desktop planner and phone checklist.
do $$
begin
  alter publication supabase_realtime add table public.grocery_list_items;
exception
  when duplicate_object then null;
end $$;
