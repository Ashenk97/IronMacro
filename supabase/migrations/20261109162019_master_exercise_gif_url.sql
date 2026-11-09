alter table public.master_exercises
  add column gif_url text;

alter table public.master_exercises
  add constraint master_exercises_gif_url_check
  check (gif_url is null or gif_url ~ '^https://[^[:space:]]+$');

comment on column public.master_exercises.gif_url is
  'HTTPS demonstration GIF. Catalog writes use the service role.';
