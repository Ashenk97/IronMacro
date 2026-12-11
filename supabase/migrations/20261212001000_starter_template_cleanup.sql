-- Optional pointers from historical logs to a template or recipe.
-- Deleting the template or recipe clears the pointer. The log row stays.

alter table public.workout_logs
  add column template_id bigint,
  add constraint workout_logs_template_id_fkey
    foreign key (template_id)
    references public.workout_templates (id)
    on delete set null;

comment on column public.workout_logs.template_id is
  'Optional workout template this session was started from. Set to null when that template is deleted.';

create index workout_logs_template_idx
  on public.workout_logs (template_id)
  where template_id is not null;

alter table public.meal_logs
  add column recipe_id bigint,
  add constraint meal_logs_recipe_id_fkey
    foreign key (recipe_id)
    references public.user_recipes (id)
    on delete set null;

comment on column public.meal_logs.recipe_id is
  'Optional recipe this meal was logged from. Set to null when that recipe is deleted.';

create index meal_logs_recipe_idx
  on public.meal_logs (recipe_id)
  where recipe_id is not null;
