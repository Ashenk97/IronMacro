import { groupGroceryByAisle, type PantryStock } from "@ironmacro/db";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { withScreenBoundary } from "@/components/screen-boundary";
import { ScreenHeading } from "@/components/tour/screen-heading";
import { Typography } from "@/components/typography";
import { BottomTabInset, elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";
import {
  aisleGroupsFromItems,
  buildShoppingNeeds,
  loadActiveGroceryList,
  loadGroceryRecipes,
  setGroceryItemChecked,
  subscribeGroceryItems,
  type ActiveGroceryList,
  type GroceryListItemRow,
  type GroceryRecipe,
} from "@/lib/grocery-db";

const DEMO_RECIPES: GroceryRecipe[] = [
  {
    id: -1,
    name: "Overnight oats",
    ingredients: [
      { foodId: 101, name: "Rolled oats", amount: 0.5, unit: "cup" },
      { foodId: 102, name: "Whole milk", amount: 200, unit: "ml" },
      { foodId: 103, name: "Chia seeds", amount: 1, unit: "tbsp" },
      { foodId: 104, name: "Blueberries", amount: 40, unit: "g" },
    ],
  },
  {
    id: -2,
    name: "Lunch bowls",
    ingredients: [
      { foodId: 105, name: "Chicken breast", amount: 120, unit: "g" },
      { foodId: 106, name: "Spinach", amount: 60, unit: "g" },
      { foodId: 107, name: "Brown rice", amount: 0.75, unit: "cup" },
    ],
  },
];

function GroceryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [recipes, setRecipes] = useState<GroceryRecipe[]>(DEMO_RECIPES);
  const [servings, setServings] = useState<Record<number, string>>({ [-1]: "5", [-2]: "6" });
  const [pantry, setPantry] = useState<Record<number, string>>({});
  const [list, setList] = useState<ActiveGroceryList | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshList = useCallback(() => {
    void loadActiveGroceryList().then((result) => {
      setList(result.list);
      if (result.notice) setNotice(result.notice);
    });
  }, []);

  useEffect(() => {
    void loadGroceryRecipes().then((result) => {
      if (result.recipes.length > 0) {
        setRecipes(result.recipes);
        setServings(
          Object.fromEntries(result.recipes.map((recipe, index) => [recipe.id, index === 0 ? "5" : "0"])),
        );
      }
      if (result.notice) setNotice(result.notice);
    });
    refreshList();
  }, [refreshList]);

  useEffect(() => {
    if (!list?.id) return;
    return subscribeGroceryItems(list.id, refreshList);
  }, [list?.id, refreshList]);

  const servingsNumeric = useMemo(() => {
    const next: Record<number, number> = {};
    for (const [id, value] of Object.entries(servings)) {
      const amount = Number(value);
      next[Number(id)] = Number.isFinite(amount) ? Math.max(0, amount) : 0;
    }
    return next;
  }, [servings]);

  const pantryStock = useMemo((): PantryStock[] => {
    return Object.entries(pantry).flatMap(([foodId, raw]) => {
      const amount = Number(raw);
      if (!Number.isFinite(amount) || amount <= 0) return [];
      const food = recipes.flatMap((recipe) => recipe.ingredients).find((item) => item.foodId === Number(foodId));
      return [{ foodId: Number(foodId), amount, unit: food?.unit ?? "g" }];
    });
  }, [pantry, recipes]);

  const preview = useMemo(
    () => buildShoppingNeeds(recipes, servingsNumeric, pantryStock),
    [pantryStock, recipes, servingsNumeric],
  );
  const previewGroups = useMemo(() => groupGroceryByAisle(preview), [preview]);
  const liveGroups = useMemo(() => (list ? aisleGroupsFromItems(list.items) : []), [list]);

  async function toggleItem(item: GroceryListItemRow) {
    lightImpact();
    const next = !item.checked;
    setList((current) =>
      current
        ? {
            ...current,
            items: current.items.map((row) => (row.id === item.id ? { ...row, checked: next } : row)),
          }
        : current,
    );
    try {
      await setGroceryItemChecked(item.id, next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update that item.");
      refreshList();
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.four },
      ]}
    >
      <ScreenHeading>
        <Typography variant="label" themeColor="textSecondary" style={styles.meta}>
          Smart grocery
        </Typography>
        <Typography variant="title">Aisle checklist</Typography>
        <Typography variant="body" themeColor="textSecondary">
          Plan batches on desktop, then tap items off here. Quantities are normalized to grams or liters.
        </Typography>
      </ScreenHeading>
      {notice ? (
        <Typography variant="body" themeColor="textSecondary">
          {notice}
        </Typography>
      ) : null}

      <Typography variant="title">Planned batches</Typography>
      {recipes.map((recipe) => (
        <View key={recipe.id} style={[styles.card, elevatedSurface(theme)]}>
          <Typography variant="body">{recipe.name}</Typography>
          <View style={styles.row}>
            <Typography variant="label" themeColor="textSecondary">
              Servings
            </Typography>
            <TextInput
              accessibilityLabel={`${recipe.name} servings`}
              keyboardType="number-pad"
              value={servings[recipe.id] ?? "0"}
              onChangeText={(value) => setServings((current) => ({ ...current, [recipe.id]: value }))}
              style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
            />
          </View>
        </View>
      ))}

      <Typography variant="title">In pantry</Typography>
      {uniqueFoods(recipes).map((food) => (
        <View key={food.foodId} style={styles.row}>
          <Typography variant="body" style={styles.flex}>
            {food.name}
          </Typography>
          <TextInput
            accessibilityLabel={`${food.name} in pantry`}
            keyboardType="decimal-pad"
            placeholder={`0 ${food.unit}`}
            placeholderTextColor={theme.textSecondary}
            value={pantry[food.foodId] ?? ""}
            onChangeText={(value) => setPantry((current) => ({ ...current, [food.foodId]: value }))}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
          />
        </View>
      ))}

      <Typography variant="title">Normalized preview</Typography>
      {previewGroups.length === 0 ? (
        <Typography variant="body" themeColor="textSecondary">
          Nothing left to buy after pantry deduction.
        </Typography>
      ) : (
        previewGroups.map((group) => (
          <View key={group.aisle} style={styles.group}>
            <Typography variant="label" themeColor="textSecondary" style={styles.meta}>
              {group.aisle}
            </Typography>
            {group.items.map((item) => (
              <View key={item.foodId} style={[styles.item, elevatedSurface(theme)]}>
                <Typography variant="body" style={styles.flex}>
                  {item.name}
                </Typography>
                <Typography variant="numeric">{item.displayQuantity}</Typography>
              </View>
            ))}
          </View>
        ))
      )}

      <Typography variant="title">Live checklist</Typography>
      {!list ? (
        <Typography variant="body" themeColor="textSecondary">
          Publish a list from the desktop grocery planner to sync check-offs here.
        </Typography>
      ) : (
        liveGroups.map((group) => (
          <View key={group.aisle} style={styles.group}>
            <Typography variant="label" themeColor="textSecondary" style={styles.meta}>
              {group.aisle}
            </Typography>
            {group.items.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.checked }}
                onPress={() => void toggleItem(item)}
                style={[styles.item, elevatedSurface(theme), item.checked ? { opacity: 0.55 } : null]}
              >
                <Typography variant="body" style={styles.flex}>
                  {item.checked ? "✓ " : ""}
                  {item.name}
                </Typography>
                <Typography variant="numeric">{item.displayQuantity}</Typography>
              </Pressable>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function uniqueFoods(recipes: readonly GroceryRecipe[]) {
  const map = new Map<number, { foodId: number; name: string; unit: string }>();
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      if (!map.has(ingredient.foodId)) {
        map.set(ingredient.foodId, {
          foodId: ingredient.foodId,
          name: ingredient.name,
          unit: ingredient.unit,
        });
      }
    }
  }
  return [...map.values()];
}

const styles = StyleSheet.create({
  page: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  meta: {
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  input: {
    minWidth: 88,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    fontVariant: ["tabular-nums"],
  },
  group: {
    gap: Spacing.two,
  },
  item: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});

export default withScreenBoundary(GroceryScreen);
