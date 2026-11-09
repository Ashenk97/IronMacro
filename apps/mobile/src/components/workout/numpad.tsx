import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";
import { applyNumpadKey, weightIncreased, type NumpadField } from "@/lib/numpad";

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [".", "0", "backspace"],
] as const;

interface NumpadProps {
  field: NumpadField;
  weight: string;
  reps: string;
  canAdd: boolean;
  onChangeField: (field: NumpadField) => void;
  onChangeWeight: (value: string) => void;
  onChangeReps: (value: string) => void;
  onAddSet: () => void;
}

export function Numpad({
  field,
  weight,
  reps,
  canAdd,
  onChangeField,
  onChangeWeight,
  onChangeReps,
  onAddSet,
}: NumpadProps) {
  const theme = useTheme();

  function press(key: string) {
    if (field === "weight") {
      const next = applyNumpadKey(weight, key, "weight");
      if (weightIncreased(weight, next)) lightImpact();
      onChangeWeight(next);
      return;
    }
    onChangeReps(applyNumpadKey(reps, key, "reps"));
  }

  return (
    <View style={[styles.pad, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.fields}>
        <FieldButton
          label="Weight kg"
          value={weight || "—"}
          selected={field === "weight"}
          onPress={() => onChangeField("weight")}
        />
        <FieldButton
          label="Reps"
          value={reps || "—"}
          selected={field === "reps"}
          onPress={() => onChangeField("reps")}
        />
      </View>
      <View style={styles.keys}>
        {KEY_ROWS.map((row) => (
          <View key={row.join()} style={styles.keyRow}>
            {row.map((key) => {
              const decimalLocked = key === "." && field !== "weight";
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === "backspace" ? "Delete" : key === "." ? "Decimal" : key}
                  accessibilityState={{ disabled: decimalLocked }}
                  disabled={decimalLocked}
                  onPress={() => press(key)}
                  style={({ pressed }) => [
                    styles.key,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.background,
                      opacity: decimalLocked ? 0.35 : 1,
                    },
                  ]}>
                  <ThemedText type="subtitle" style={styles.keyLabel}>
                    {key === "backspace" ? "⌫" : key}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add set"
        disabled={!canAdd}
        onPress={onAddSet}
        style={({ pressed }) => [
          styles.add,
          { backgroundColor: theme.text, opacity: !canAdd ? 0.35 : pressed ? 0.8 : 1 },
        ]}>
        <ThemedText type="smallBold" style={{ color: theme.background }}>
          Add set
        </ThemedText>
      </Pressable>
    </View>
  );
}

function FieldButton({
  label,
  value,
  selected,
  onPress,
}: {
  label: string;
  value: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${value}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.field,
        {
          backgroundColor: theme.background,
          borderColor: selected ? theme.text : "transparent",
        },
      ]}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="subtitle">{value}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
  },
  fields: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  field: {
    flex: 1,
    borderWidth: 2,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  keys: {
    gap: Spacing.two,
  },
  keyRow: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  key: {
    flex: 1,
    height: 52,
    borderRadius: Spacing.three,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 24,
    lineHeight: 28,
  },
  add: {
    height: 48,
    borderRadius: Spacing.three,
    alignItems: "center",
    justifyContent: "center",
  },
});
