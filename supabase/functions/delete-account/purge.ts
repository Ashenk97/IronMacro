/** Exact phrase the profile screen requires before this function runs. */
export const DELETE_CONFIRMATION = "DELETE IRON MACRO";

/**
 * Owner tables only. Catalog tables (master_foods, master_exercises, master_supplements)
 * are shared and are not in this list. Children come before profiles so the delete
 * does not depend on a later cascade.
 */
export const USER_PURGE_TABLES = [
  { table: "workout_sets", column: "profile_id" },
  { table: "workout_logs", column: "profile_id" },
  { table: "workout_templates", column: "profile_id" },
  { table: "meal_logs", column: "profile_id" },
  { table: "daily_supplements", column: "profile_id" },
  { table: "user_recipes", column: "profile_id" },
  { table: "body_measurements", column: "profile_id" },
  { table: "grocery_list_items", column: "profile_id" },
  { table: "grocery_lists", column: "profile_id" },
  { table: "user_default_supplements", column: "profile_id" },
  { table: "user_stack_settings", column: "profile_id" },
  { table: "profiles", column: "id" },
] as const;

export function confirmationMatches(value: unknown): boolean {
  return typeof value === "string" && value.trim() === DELETE_CONFIRMATION;
}
