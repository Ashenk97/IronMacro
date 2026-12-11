"use client";

import {
  aggregateGroceryList,
  groupGroceryByAisle,
  isSupabaseConfigured,
  remoteIsNewer,
  type AggregatedGroceryNeed,
  type GroceryAisle,
  type PantryStock,
  type PlannedRecipeBatch,
} from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";
import { loadRecipes, type SavedRecipe } from "@/lib/recipe-db";

export interface GroceryListItemRow {
  id: number;
  listId: number;
  foodId: number | null;
  name: string;
  aisle: GroceryAisle;
  quantityMetric: number;
  metricUnit: "g" | "l";
  pantryMetric: number;
  displayQuantity: string;
  checked: boolean;
  sortOrder: number;
  updatedAt: string | null;
}

export interface ActiveGroceryList {
  id: number;
  title: string;
  items: GroceryListItemRow[];
}

interface QueryError {
  message: string;
  name?: string;
}

interface GroceryClient {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null };
      error: QueryError | null;
    }>;
  };
  channel(name: string): {
    on(
      event: "postgres_changes",
      filter: Record<string, string>,
      callback: (payload: RealtimeChange) => void,
    ): { subscribe(): unknown };
  };
  removeChannel(channel: unknown): Promise<unknown>;
  from(table: "grocery_lists"): {
    select(columns: string): {
      eq(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): Promise<{
            data: { id: number; title: string }[] | null;
            error: QueryError | null;
          }>;
        };
      };
    };
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        single(): Promise<{
          data: { id: number; title: string } | null;
          error: QueryError | null;
        }>;
      };
    };
  };
  from(table: "grocery_list_items"): {
    select(columns: string): {
      eq(column: string, value: number | string): {
        eq(column: string, value: string): {
          order(
            column: string,
            options: { ascending: boolean },
          ): Promise<{
            data: ItemRow[] | null;
            error: QueryError | null;
          }>;
        };
      };
    };
    insert(values: Record<string, unknown>[]): Promise<{ error: QueryError | null }>;
    update(values: Record<string, unknown>): {
      eq(column: string, value: number): {
        eq(column: string, value: string): Promise<{ error: QueryError | null }>;
      };
    };
  };
}

interface ItemRow {
  id: number;
  list_id: number;
  food_id: number | null;
  name: string;
  aisle: string;
  quantity_metric: number | string;
  metric_unit: string;
  pantry_metric: number | string;
  display_quantity: string;
  checked: boolean;
  sort_order: number;
  updated_at?: string | null;
}

export function recipesToBatches(
  recipes: readonly SavedRecipe[],
  servingsByRecipe: Readonly<Record<number, number>>,
): PlannedRecipeBatch[] {
  return recipes.flatMap((recipe) => {
    const servings = servingsByRecipe[recipe.id] ?? 0;
    if (servings <= 0) return [];
    return [
      {
        recipeId: recipe.id,
        name: recipe.name,
        servings,
        ingredients: recipe.ingredients.map((ingredient) => ({
          foodId: ingredient.foodId,
          name: ingredient.name,
          amount: ingredient.amount,
          unit: ingredient.unit,
        })),
      },
    ];
  });
}

export function buildShoppingNeeds(
  recipes: readonly SavedRecipe[],
  servingsByRecipe: Readonly<Record<number, number>>,
  pantry: readonly PantryStock[],
): AggregatedGroceryNeed[] {
  return aggregateGroceryList(recipesToBatches(recipes, servingsByRecipe), pantry);
}

export async function loadPlannerRecipes() {
  return loadRecipes();
}

export async function loadActiveGroceryList(): Promise<{
  configured: boolean;
  signedIn: boolean;
  list: ActiveGroceryList | null;
  notice: string | null;
}> {
  if (!configured()) {
    return {
      configured: false,
      signedIn: false,
      list: null,
      notice: "Supabase is not configured, so grocery lists cannot sync yet.",
    };
  }

  try {
    const db = tables();
    const { data: auth, error: authError } = await db.auth.getUser();
    if (!auth.user) {
      if (authError && authError.name !== "AuthSessionMissingError") throw new Error(authError.message);
      return { configured: true, signedIn: false, list: null, notice: "Sign in to sync a grocery list." };
    }

    const { data: lists, error: listError } = await db
      .from("grocery_lists")
      .select("id,title")
      .eq("profile_id", auth.user.id)
      .order("updated_at", { ascending: false })
      .limit(1);
    if (listError) throw new Error(listError.message);
    const list = lists?.[0];
    if (!list) return { configured: true, signedIn: true, list: null, notice: null };

    const { data: items, error: itemError } = await db
      .from("grocery_list_items")
      .select(
        "id,list_id,food_id,name,aisle,quantity_metric,metric_unit,pantry_metric,display_quantity,checked,sort_order,updated_at",
      )
      .eq("list_id", list.id)
      .eq("profile_id", auth.user.id)
      .order("sort_order", { ascending: true });
    if (itemError) throw new Error(itemError.message);

    return {
      configured: true,
      signedIn: true,
      list: {
        id: Number(list.id),
        title: list.title,
        items: (items ?? []).map(toItem),
      },
      notice: null,
    };
  } catch (error) {
    return {
      configured: true,
      signedIn: false,
      list: null,
      notice: error instanceof Error ? error.message : "Could not load the grocery list.",
    };
  }
}

export async function publishGroceryList(input: {
  title: string;
  needs: readonly AggregatedGroceryNeed[];
}): Promise<ActiveGroceryList> {
  const db = tables();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new Error("Sign in to save a grocery list.");

  const { data: list, error: listError } = await db
    .from("grocery_lists")
    .insert({ profile_id: auth.user.id, title: input.title })
    .select("id,title")
    .single();
  if (listError || !list) throw new Error(listError?.message ?? "Could not create the grocery list.");

  const rows = input.needs.map((need, index) => ({
    list_id: list.id,
    profile_id: auth.user!.id,
    food_id: need.foodId,
    name: need.name,
    aisle: need.aisle,
    quantity_metric: need.toBuy,
    metric_unit: need.unit,
    pantry_metric: need.inPantry,
    display_quantity: need.displayQuantity,
    checked: false,
    sort_order: index,
  }));

  if (rows.length > 0) {
    const { error: itemError } = await db.from("grocery_list_items").insert(rows);
    if (itemError) throw new Error(itemError.message);
  }

  const published = await loadActiveGroceryList();
  if (!published.list) throw new Error("Grocery list was created but could not be reloaded.");
  return published.list;
}

export async function setGroceryItemChecked(itemId: number, checked: boolean): Promise<void> {
  const db = tables();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new Error("Sign in to update the checklist.");
  const { error } = await db
    .from("grocery_list_items")
    .update({ checked })
    .eq("id", itemId)
    .eq("profile_id", auth.user.id);
  if (error) throw new Error(error.message);
}

const itemUpdatedAt = new Map<number, string>();

export function subscribeGroceryItems(listId: number, onChange: () => void): () => void {
  if (!configured()) return () => undefined;
  const db = tables();
  const channel = db
    .channel(`grocery-list-${listId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "grocery_list_items",
        filter: `list_id=eq.${listId}`,
      },
      (payload) => {
        if (!acceptRealtimeRow(payload)) return;
        onChange();
      },
    )
    .subscribe();

  return () => {
    void db.removeChannel(channel);
  };
}

export function aisleGroupsFromItems(items: readonly GroceryListItemRow[]) {
  const aisleOrder = groupGroceryByAisle(
    items.map((item) => ({
      foodId: item.foodId ?? 0,
      name: item.name,
      required: item.quantityMetric + item.pantryMetric,
      inPantry: item.pantryMetric,
      toBuy: item.quantityMetric,
      unit: item.metricUnit,
      aisle: item.aisle,
      displayQuantity: item.displayQuantity,
    })),
  );
  return aisleOrder.map((group) => ({
    aisle: group.aisle,
    items: items.filter((item) => item.aisle === group.aisle),
  }));
}

function toItem(row: ItemRow): GroceryListItemRow {
  const item: GroceryListItemRow = {
    id: Number(row.id),
    listId: Number(row.list_id),
    foodId: row.food_id == null ? null : Number(row.food_id),
    name: row.name,
    aisle: row.aisle as GroceryAisle,
    quantityMetric: Number(row.quantity_metric),
    metricUnit: row.metric_unit === "l" ? "l" : "g",
    pantryMetric: Number(row.pantry_metric),
    displayQuantity: row.display_quantity,
    checked: row.checked === true,
    sortOrder: Number(row.sort_order),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
  };
  if (item.updatedAt) itemUpdatedAt.set(item.id, item.updatedAt);
  return item;
}

interface RealtimeChange {
  eventType?: string;
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
}

function acceptRealtimeRow(payload: RealtimeChange): boolean {
  const deleted = payload.eventType === "DELETE";
  const row = deleted ? payload.old : payload.new;
  const id = Number(row?.id);
  const remote = typeof row?.updated_at === "string" ? row.updated_at : null;
  const local = Number.isInteger(id) ? (itemUpdatedAt.get(id) ?? null) : null;
  if (deleted) return !remoteIsNewer(local, remote);
  if (!remoteIsNewer(remote, local)) return false;
  if (Number.isInteger(id) && remote) itemUpdatedAt.set(id, remote);
  return true;
}

function tables(): GroceryClient {
  return createClient() as unknown as GroceryClient;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
