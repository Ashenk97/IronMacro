import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  EQUIPMENT_FILTERS,
  FOOD_TYPE_FILTERS,
  MUSCLE_FILTERS,
  type CatalogFilterSelection,
  type EquipmentFilterId,
  type FoodTypeId,
  type MuscleFilterId,
} from "@ironmacro/db";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import type { CatalogScope } from "@/lib/catalog-cache/types";

export function SearchFilters({
  scope,
  filters,
  onChange,
}: {
  scope: CatalogScope;
  filters: CatalogFilterSelection;
  onChange: (filters: CatalogFilterSelection) => void;
}) {
  const showExercises = scope !== "ingredient";
  const showFoods = scope !== "exercise";

  return (
    <View style={styles.groups}>
      {showExercises ? (
        <>
          <FilterRow
            label="Muscle"
            options={MUSCLE_FILTERS}
            selected={filters.muscles}
            onToggle={(id) => onChange({ ...filters, muscles: toggle(filters.muscles, id) })}
          />
          <FilterRow
            label="Equipment"
            options={EQUIPMENT_FILTERS}
            selected={filters.equipment}
            onToggle={(id) => onChange({ ...filters, equipment: toggle(filters.equipment, id) })}
          />
        </>
      ) : null}
      {showFoods ? (
        <FilterRow
          label="Food type"
          options={FOOD_TYPE_FILTERS}
          selected={filters.foodTypes}
          onToggle={(id) => onChange({ ...filters, foodTypes: toggle(filters.foodTypes, id) })}
        />
      ) : null}
    </View>
  );
}

function FilterRow<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  selected: readonly T[];
  onToggle: (id: T) => void;
}) {
  const theme = useTheme();

  return (
    <View style={styles.group}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {options.map((option) => {
          const pressed = selected.includes(option.id);
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: pressed }}
              accessibilityLabel={option.label}
              onPress={() => onToggle(option.id)}
              style={[
                styles.pill,
                { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
              ]}>
              <ThemedText type="small">{option.label}</ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function toggle<T extends MuscleFilterId | EquipmentFilterId | FoodTypeId>(current: readonly T[], id: T): T[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

const styles = StyleSheet.create({
  groups: {
    paddingBottom: Spacing.two,
    gap: Spacing.two,
  },
  group: {
    gap: Spacing.one,
  },
  label: {
    paddingHorizontal: Spacing.four,
  },
  pills: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
