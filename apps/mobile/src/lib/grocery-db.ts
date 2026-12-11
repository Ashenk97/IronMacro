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

import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { supabase } from "@/lib/supabase";

export interface GroceryRecipe {
  id: number;
  name: string;
  ingredients: { foodId: number; name: string; amount: number; unit: string }[];
}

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

interface GroceryClient {
  auth: {
    getSession(): Promise<{ data: { session: { user: { id: string } } | null } }>;
  };
  channel(name: string): {
    on(
      event: "postgres_changes",
      filter: Record<string, string>,
      callback: (payload: RealtimeChange) => void,
    ): { subscribe(): unknown };
  };
  removeChannel(channel: unknown): Promise<unknown>;
  from(table: "user_recipes"): {
    select(columns: string): {
      eq(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): Promise<{
            data: { id: number; name: string; ingredients: unknown }[] | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };
  from(table: "grocery_lists"): {
    select(columns: string): {
      eq(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): Promise<{
            data: { id: number; title: string }[] | null;
            error: { message: string } | null;
          }>;
        };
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
          ): Promise<{ data: ItemRow[] | null; error: { message: string } | null }>;
        };
      };
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: number): {
        eq(column: string, value: string): Promise<{ error: { message: string } | null }>;
      };
    };
  };
}

export function buildShoppingNeeds(
  recipes: readonly GroceryRecipe[],
  servingsByRecipe: Readonly<Record<number, number>>,
  pantry: readonly PantryStock[],
): AggregatedGroceryNeed[] {
  const batches: PlannedRecipeBatch[] = recipes.flatMap((recipe) => {
    const servings = servingsByRecipe[recipe.id] ?? 0;
    if (servings <= 0) return [];
    return [
      {
        recipeId: recipe.id,
        name: recipe.name,
        servings,
        ingredients: recipe.ingredients,
      },
    ];
  });
  return aggregateGroceryList(batches, pantry);
}

export async function loadGroceryRecipes(): Promise<{ recipes: GroceryRecipe[]; notice: string | null }> {
  if (!configured() || !supabase) return { recipes: [], notice: null };
  const db = supabase as unknown as GroceryClient;
  const userId = await currentUserId(db);
  if (!userId) return { recipes: [], notice: "Sign in to load recipes for shopping." };

  const { data, error } = await db
    .from("user_recipes")
    .select("id,name,ingredients")
    .eq("profile_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    if (!(await deviceIsOnlineNow())) {
      return { recipes: [], notice: "You're offline. Recipes will load when you reconnect." };
    }
    return { recipes: [], notice: error.message };
  }

  return {
    recipes: (data ?? []).map((row) => ({
      id: Number(row.id),
      name: row.name,
      ingredients: parseIngredients(row.ingredients),
    })),
    notice: null,
  };
}

export async function loadActiveGroceryList(): Promise<{
  list: ActiveGroceryList | null;
  notice: string | null;
}> {
  if (!configured() || !supabase) {
    return { list: null, notice: "Supabase is not configured." };
  }
  const db = supabase as unknown as GroceryClient;
  const userId = await currentUserId(db);
  if (!userId) return { list: null, notice: "Sign in to sync the aisle checklist." };

  const { data: lists, error: listError } = await db
    .from("grocery_lists")
    .select("id,title")
    .eq("profile_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (listError) {
    if (!(await deviceIsOnlineNow())) {
      return { list: null, notice: "You're offline. The checklist will sync when you reconnect." };
    }
    return { list: null, notice: listError.message };
  }
  const list = lists?.[0];
  if (!list) return { list: null, notice: null };

  const { data: items, error: itemError } = await db
    .from("grocery_list_items")
    .select(
      "id,list_id,food_id,name,aisle,quantity_metric,metric_unit,pantry_metric,display_quantity,checked,sort_order,updated_at",
    )
    .eq("list_id", list.id)
    .eq("profile_id", userId)
    .order("sort_order", { ascending: true });
  if (itemError) return { list: null, notice: itemError.message };

  return {
    list: {
      id: Number(list.id),
      title: list.title,
      items: (items ?? []).map(toItem),
    },
    notice: null,
  };
}

export async function setGroceryItemChecked(itemId: number, checked: boolean): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const db = supabase as unknown as GroceryClient;
  const userId = await currentUserId(db);
  if (!userId) throw new Error("Sign in to update the checklist.");
  const { error } = await db
    .from("grocery_list_items")
    .update({ checked })
    .eq("id", itemId)
    .eq("profile_id", userId);
  if (error) throw new Error(error.message);
}

export function subscribeGroceryItems(listId: number, onChange: () => void): () => void {
  if (!supabase) return () => undefined;
  const db = supabase as unknown as GroceryClient;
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
  const order = groupGroceryByAisle(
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
  return order.map((group) => ({
    aisle: group.aisle,
    items: items.filter((item) => item.aisle === group.aisle),
  }));
}

function parseIngredients(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const foodId = Number(record.food_id);
    const amount = Number(record.amount);
    const name = typeof record.name === "string" ? record.name : "Ingredient";
    const unit = typeof record.unit === "string" ? record.unit : "g";
    if (!Number.isFinite(foodId) || !Number.isFinite(amount)) return [];
    return [{ foodId, name, amount, unit }];
  });
}

const itemUpdatedAt = new Map<number, string>();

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

async function currentUserId(db: GroceryClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session?.user.id) return data.session.user.id;
  const persisted = await readPersistedAuthSession();
  return persisted?.userId ?? null;
}

function configured(): boolean {
  return isSupabaseConfigured(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
