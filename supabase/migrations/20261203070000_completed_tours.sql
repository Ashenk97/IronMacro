-- Tour ids a member has already finished. The web app launches web_core_v1 once.

alter table public.profiles
  add column completed_tours text[] not null default '{}';

comment on column public.profiles.completed_tours is
  'Tour ids the member has finished. web_core_v1 is the first-run dashboard tour.';
