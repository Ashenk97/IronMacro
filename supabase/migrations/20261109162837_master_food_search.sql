alter table public.master_foods
  add column search_vector tsvector
  generated always as (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(brand, ''))
  ) stored;

create index master_foods_search_vector_idx
  on public.master_foods
  using gin (search_vector);

comment on column public.master_foods.search_vector is
  'English full-text document for the food name and brand. Catalog search uses this column.';
