import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { BlurUp } from "@/components/blur-up";
import { ThemedText } from "@/components/themed-text";
import { elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import type { MasterExercise } from "@/lib/exercise-search";

interface ExerciseRowProps {
  exercise: MasterExercise;
  selected: boolean;
  onPress: (exercise: MasterExercise) => void;
}

export const ExerciseRow = memo(function ExerciseRow({
  exercise,
  selected,
  onPress,
}: ExerciseRowProps) {
  const theme = useTheme();
  const detail = [exercise.equipment, ...exercise.primary_muscles].filter(Boolean).join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => onPress(exercise)}
      style={[
        styles.row,
        elevatedSurface(theme),
        selected ? { backgroundColor: theme.backgroundSelected } : null,
      ]}>
      {exercise.gifUrl ? (
        <BlurUp uri={exercise.gifUrl} label="" style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: theme.backgroundSelected }]} />
      )}
      <View style={styles.copy}>
        <ThemedText type="smallBold">{exercise.name}</ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
});
