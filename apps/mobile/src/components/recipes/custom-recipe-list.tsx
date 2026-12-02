import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { EmptyStateCard } from "@/components/empty-state";
import { SwipeRow } from "@/components/swipe-row";
import { ThemedText } from "@/components/themed-text";
import { elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";
import { deleteCustomRecipe, loadCustomRecipes, type CustomRecipe } from "@/lib/recipes";

export function CustomRecipeList() {
  const theme = useTheme();
  const [recipes, setRecipes] = useState<CustomRecipe[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadCustomRecipes().then((result) => {
      if (cancelled) return;
      setRecipes(result.recipes);
      setNotice(result.notice);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function remove(recipe: CustomRecipe) {
    lightImpact();
    setRecipes((current) => current.filter((row) => row.id !== recipe.id));
    void deleteCustomRecipe(recipe.id).catch((error: unknown) => {
      setRecipes((current) => (current.some((row) => row.id === recipe.id) ? current : [recipe, ...current]));
      setNotice(error instanceof Error ? error.message : "Could not delete that recipe.");
    });
  }

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">Custom recipes</ThemedText>
      {notice ? (
        <ThemedText type="small" themeColor="textSecondary">
          {notice}
        </ThemedText>
      ) : null}
      {recipes.length === 0 && !notice ? (
        <EmptyStateCard
          scene="empty-prep"
          headline="No recipes saved"
          description="Name a recipe to start building from catalog foods."
          actionLabel="+ Add first recipe"
          entryLabel="Recipe name"
          entryPlaceholder="Overnight oats"
          onSubmit={(value) => setNotice(`Name “${value}” is ready — finish the recipe on web for now.`)}
        />
      ) : null}
      {recipes.map((recipe) => (
        <SwipeRow key={recipe.id} onDelete={() => remove(recipe)}>
          <View style={[styles.row, elevatedSurface(theme)]}>
            <ThemedText type="smallBold">{recipe.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {recipe.portions} {recipe.portions === 1 ? "portion" : "portions"} · {recipe.calories} kcal
            </ThemedText>
          </View>
        </SwipeRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  row: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.one,
  },
});
