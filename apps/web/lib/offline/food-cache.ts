import { putFoods, readAllFoods } from "@/lib/offline/db";
import { matchCachedFoods } from "@/lib/offline/food-match";
import { MASTER_SEARCH_LIMIT } from "@/lib/master-search";
import type { FoodChoice } from "@/lib/nutrition-db";

export async function rememberFoods(foods: readonly FoodChoice[]): Promise<void> {
  await putFoods(foods);
}

export async function searchCachedFoods(query: string): Promise<FoodChoice[]> {
  const foods = await readAllFoods<FoodChoice>();
  return matchCachedFoods(foods, query, MASTER_SEARCH_LIMIT);
}
