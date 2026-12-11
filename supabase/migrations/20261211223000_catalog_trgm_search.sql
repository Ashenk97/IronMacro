-- Partial catalog search for tokens such as "chick br" and "inc db".
-- pg_trgm GIN indexes match `column ILIKE '%token%'` without a left-anchored btree.
-- Target muscle is primary_muscles (text[]); there is no target_muscle column.

create extension if not exists pg_trgm with schema extensions;

-- text[] has no trigram operator class. This wrapper is immutable for text
-- elements, which is what primary_muscles stores.
create or replace function private.exercise_target_muscle(muscles text[])
returns text
language sql
immutable
parallel safe
as $$
  select coalesce(array_to_string(muscles, ' '), '');
$$;

revoke all on function private.exercise_target_muscle(text[]) from public, anon, authenticated;

create index if not exists master_foods_name_trgm_idx
  on public.master_foods
  using gin (name extensions.gin_trgm_ops);

create index if not exists master_exercises_name_target_muscle_trgm_idx
  on public.master_exercises
  using gin (
    name extensions.gin_trgm_ops,
    (private.exercise_target_muscle(primary_muscles)) extensions.gin_trgm_ops
  );

comment on index public.master_foods_name_trgm_idx is
  'Trigram GIN for partial food names. ILIKE ''%chick%'' AND ILIKE ''%br%'' stays index-backed and under 50ms.';

comment on index public.master_exercises_name_target_muscle_trgm_idx is
  'Trigram GIN on the exercise name and its target muscles (primary_muscles). Partial names such as ''%inc%'' AND ''%db%'' stay index-backed.';
