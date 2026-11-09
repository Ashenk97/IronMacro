import {
  applyExerciseFilters,
  applyFoodFilters,
  catalogRequestPlan,
  catalogSearchText,
  CATALOG_SEARCH_LIMIT,
  type CatalogRequestPlan,
  type CatalogSearchScope,
} from "./catalog-filters.ts";

export interface CatalogQueryHit {
  kind: "exercise" | "ingredient" | "recipe";
  id: number;
  name: string;
  detail: string;
  imageUrl?: string | null;
}

export interface RemoteCatalogHits {
  exercises: CatalogQueryHit[] | null;
  foods: CatalogQueryHit[] | null;
  recipes: CatalogQueryHit[] | null;
}

export interface CatalogQueryRequest {
  text: string;
  scope: CatalogSearchScope;
  muscles: readonly string[];
  equipment: readonly string[];
  foodTypes: readonly string[];
  userId: string;
  cachedRaw?: boolean;
}

interface QueryError {
  message: string;
}

interface QueryResult<T> {
  data: T[] | null;
  error: QueryError | null;
}

interface FilteredQuery<T> {
  eq(column: string, value: string): FilteredQuery<T>;
  in(column: string, values: readonly string[]): FilteredQuery<T>;
  overlaps(column: string, values: readonly string[]): FilteredQuery<T>;
  is(column: string, value: null): FilteredQuery<T>;
  not(column: string, operator: "is", value: null): FilteredQuery<T>;
  ilike(column: string, pattern: string): FilteredQuery<T>;
  order(column: string, options?: { ascending: boolean }): FilteredQuery<T>;
  range(from: number, to: number): PromiseLike<QueryResult<T>>;
}

export interface CatalogQuerySource {
  from(table: "master_exercises"): {
    select(columns: string): FilteredQuery<ExerciseQueryRow>;
  };
  from(table: "master_foods"): {
    select(columns: string): FilteredQuery<FoodQueryRow>;
  };
  from(table: "user_recipes"): {
    select(columns: string): FilteredQuery<RecipeQueryRow>;
  };
}

interface ExerciseQueryRow {
  id: number | string;
  name: string;
  equipment: string | null;
  primary_muscles: string[] | null;
  gif_url?: string | null;
}

interface FoodQueryRow {
  id: number | string;
  name: string;
  brand: string | null;
  serving_size: number | string;
  serving_unit: string | null;
  calories_kcal: number | string;
  protein_g: number | string;
}

interface RecipeQueryRow {
  id: number | string;
  name: string;
  portions: number | string;
  calories_kcal: number | string;
  protein_g: number | string;
}

const EMPTY_REMOTE: RemoteCatalogHits = { exercises: null, foods: null, recipes: null };

export async function queryFilteredCatalog(
  source: CatalogQuerySource,
  request: CatalogQueryRequest,
  options: { pageSize?: number; limit?: number } = {},
): Promise<RemoteCatalogHits> {
  const plan = catalogRequestPlan(request);
  if (!plan.exercises && !plan.foods && !plan.recipes) return EMPTY_REMOTE;

  const pageSize = options.pageSize ?? 1000;
  const limit = options.limit ?? CATALOG_SEARCH_LIMIT;
  const terms = searchTerms(request.text);

  const [exercises, foods, recipes] = await Promise.all([
    plan.exercises ? collectExercises(source, request, terms, pageSize, limit) : Promise.resolve(null),
    plan.foods ? collectFoods(source, plan, terms, pageSize, limit) : Promise.resolve(null),
    plan.recipes ? collectRecipes(source, request.userId, terms, pageSize, limit) : Promise.resolve(null),
  ]);

  return { exercises, foods, recipes };
}

async function collectExercises(
  source: CatalogQuerySource,
  request: CatalogQueryRequest,
  terms: readonly string[],
  pageSize: number,
  limit: number,
): Promise<CatalogQueryHit[]> {
  return collect(pageSize, limit, (from, to) => {
    let query = applyExerciseFilters(
      source.from("master_exercises").select("id,name,equipment,primary_muscles,gif_url"),
      request,
    );
    query = applyTerms(query, terms);
    return query.order("name", { ascending: true }).range(from, to);
  }).then((rows) => rows.flatMap((row) => exerciseHit(row) ?? []));
}

async function collectFoods(
  source: CatalogQuerySource,
  plan: CatalogRequestPlan,
  terms: readonly string[],
  pageSize: number,
  limit: number,
): Promise<CatalogQueryHit[]> {
  return collect(pageSize, limit, (from, to) => {
    let query = applyFoodFilters(
      source
        .from("master_foods")
        .select("id,name,brand,serving_size,serving_unit,calories_kcal,protein_g"),
      plan.brand,
    );
    query = applyTerms(query, terms);
    return query.order("name", { ascending: true }).range(from, to);
  }).then((rows) => rows.flatMap((row) => foodHit(row, plan.brand) ?? []));
}

async function collectRecipes(
  source: CatalogQuerySource,
  userId: string,
  terms: readonly string[],
  pageSize: number,
  limit: number,
): Promise<CatalogQueryHit[]> {
  return collect(pageSize, limit, (from, to) => {
    let query = source
      .from("user_recipes")
      .select("id,name,portions,calories_kcal,protein_g")
      .eq("profile_id", userId);
    query = applyTerms(query, terms);
    return query.order("name", { ascending: true }).range(from, to);
  }).then((rows) => rows.flatMap((row) => recipeHit(row) ?? []));
}

function applyTerms<T>(query: FilteredQuery<T>, terms: readonly string[]): FilteredQuery<T> {
  return terms.reduce((next, term) => next.ilike("name", `%${term}%`), query);
}

async function collect<T>(
  pageSize: number,
  limit: number,
  fetchPage: (from: number, to: number) => PromiseLike<QueryResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; rows.length < limit; from += pageSize) {
    const to = from + Math.min(pageSize, limit - rows.length) - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < to - from + 1) break;
  }
  return rows.slice(0, limit);
}

function exerciseHit(row: ExerciseQueryRow): CatalogQueryHit | null {
  const id = integer(row.id);
  const name = text(row.name);
  if (id === null || !name) return null;
  const muscles = Array.isArray(row.primary_muscles)
    ? row.primary_muscles.filter((muscle): muscle is string => typeof muscle === "string" && muscle.trim().length > 0)
    : [];
  return {
    kind: "exercise",
    id,
    name,
    detail: [text(row.equipment), ...muscles].filter((part): part is string => Boolean(part)).join(" · "),
    imageUrl: mediaUrl(row.gif_url),
  };
}

function foodHit(row: FoodQueryRow, brand: CatalogRequestPlan["brand"]): CatalogQueryHit | null {
  const id = integer(row.id);
  const name = text(row.name);
  const brandName = text(row.brand);
  if (id === null || !name) return null;
  if (brand === "raw" && brandName) return null;
  if (brand === "branded" && !brandName) return null;
  const servingSize = number(row.serving_size);
  const calories = number(row.calories_kcal);
  const protein = number(row.protein_g);
  if (servingSize === null || calories === null || protein === null || servingSize <= 0) return null;
  const brandPrefix = brandName ? `${brandName} · ` : "";
  return {
    kind: "ingredient",
    id,
    name,
    detail: `${brandPrefix}${formatNumber(servingSize)} ${text(row.serving_unit) ?? "g"} · ${formatNumber(calories)} kcal · ${formatNumber(protein)} g protein`,
  };
}

function recipeHit(row: RecipeQueryRow): CatalogQueryHit | null {
  const id = integer(row.id);
  const name = text(row.name);
  const portions = number(row.portions);
  const calories = number(row.calories_kcal);
  const protein = number(row.protein_g);
  if (id === null || !name || portions === null || calories === null || protein === null) return null;
  return {
    kind: "recipe",
    id,
    name,
    detail: `${formatNumber(portions)} portions · ${formatNumber(calories)} kcal · ${formatNumber(protein)} g protein`,
  };
}

function searchTerms(query: string): string[] {
  const text = catalogSearchText(query);
  return text ? text.split(" ") : [];
}

function integer(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function number(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function mediaUrl(value: unknown): string | null {
  const url = text(value);
  return url && /^https:\/\/\S+$/.test(url) ? url : null;
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
