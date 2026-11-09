import { isSupabaseConfigured, queryFilteredCatalog, type CatalogFilterSelection, type CatalogQueryHit, type CatalogQuerySource, type CatalogSearchScope } from "@ironmacro/db";

import { createClient } from "@/lib/supabase/client";

export interface WebCatalogHit extends CatalogQueryHit {
  key: string;
  kindLabel: string;
}

export async function searchWebCatalog(input: {
  text: string;
  scope: CatalogSearchScope;
  filters: CatalogFilterSelection;
}): Promise<{ hits: WebCatalogHit[]; notice: string | null }> {
  if (
    !isSupabaseConfigured(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
  ) {
    return { hits: [], notice: "Supabase is not configured, so this search cannot reach the catalog." };
  }

  const db = createClient() as unknown as CatalogQuerySource & {
    auth: {
      getUser(): Promise<{
        data: { user: { id: string } | null };
        error: { message: string; name?: string } | null;
      }>;
    };
  };
  const { data, error } = await db.auth.getUser();
  if (!data.user) {
    if (error && error.name !== "AuthSessionMissingError") throw new Error(error.message);
    return { hits: [], notice: "Sign in to search exercises, foods, and your recipes." };
  }

  const remote = await queryFilteredCatalog(db, {
    ...input.filters,
    text: input.text,
    scope: input.scope,
    userId: data.user.id,
  });
  const hits = [...(remote.exercises ?? []), ...(remote.foods ?? []), ...(remote.recipes ?? [])]
    .sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" }) || left.id - right.id)
    .map((hit) => ({
      ...hit,
      key: `${hit.kind}-${hit.id}`,
      kindLabel: hit.kind === "exercise" ? "Exercise" : hit.kind === "recipe" ? "Recipe" : "Ingredient",
    }));
  return { hits, notice: null };
}
