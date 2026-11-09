import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { SwipeRow } from "@/components/swipe-row";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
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
        <ThemedText type="small" themeColor="textSecondary">
          Saved recipes show up here.
        </ThemedText>
      ) : null}
      {recipes.map((recipe) => (
        <SwipeRow key={recipe.id} onDelete={() => remove(recipe)}>
          <View style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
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
