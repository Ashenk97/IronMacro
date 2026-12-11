import {
  CUSTOM_EQUIPMENT,
  CUSTOM_MUSCLE_TARGETS,
  customExerciseSummary,
  parseCustomExerciseDraft,
  type CustomExercise,
} from "@ironmacro/db";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { deleteCustomExercise, loadCustomExercises, saveCustomExerciseDraft } from "@/lib/custom-exercises";
import { lightImpact } from "@/lib/haptics";

interface ShareDraft {
  muscleId: string;
  percent: string;
}

const EMPTY_SHARES: ShareDraft[] = [
  { muscleId: "upper-chest", percent: "" },
  { muscleId: "front-delts", percent: "" },
];

export function CustomExerciseCreator({
  onChange,
}: {
  onChange?: (exercises: CustomExercise[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [equipment, setEquipment] = useState("dumbbell");
  const [shares, setShares] = useState<ShareDraft[]>(EMPTY_SHARES);
  const [saved, setSaved] = useState<CustomExercise[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadCustomExercises().then((exercises) => {
      if (!cancelled) setSaved(exercises);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const total = Math.round(shares.reduce((sum, share) => sum + (Number(share.percent) || 0), 0) * 10) / 10;

  async function save() {
    const draft = {
      name,
      equipment,
      shares: shares.map((share) => ({ muscleId: share.muscleId, percent: Number(share.percent) })),
    };
    const parsed = parseCustomExerciseDraft(draft);
    if (!parsed.ok) {
      setMessage(parsed.message);
      return;
    }
    setSaving(true);
    setMessage(null);
    const result = await saveCustomExerciseDraft(draft);
    setSaving(false);
    setSaved(result.exercises);
    onChange?.(result.exercises);
    if (result.message) {
      setMessage(result.message);
      return;
    }
    setName("");
    setShares(EMPTY_SHARES);
  }

  async function remove(id: string) {
    const notice = await deleteCustomExercise(id);
    if (notice) {
      setMessage(notice);
      return;
    }
    const next = saved.filter((exercise) => exercise.id !== id);
    setSaved(next);
    onChange?.(next);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Create a custom exercise"
        onPress={() => {
          lightImpact();
          setOpen(true);
        }}
        style={styles.trigger}
      >
        <ThemedText type="small">Custom exercise</ThemedText>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={{ paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.four }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.white}>
              Custom exercise
            </ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close custom exercise" onPress={() => setOpen(false)}>
              <ThemedText style={styles.white}>Close</ThemedText>
            </Pressable>
          </View>
          <ThemedText type="small" style={styles.meta}>
            Split the muscle work so it totals 100%. Logged sets paint the heatmap and count toward weekly volume by those percentages.
          </ThemedText>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Incline squeeze press"
            placeholderTextColor="#71717A"
            accessibilityLabel="Exercise name"
            style={styles.input}
          />
          <ThemedText type="small" style={styles.meta}>
            Equipment
          </ThemedText>
          <View style={styles.wrap}>
            {CUSTOM_EQUIPMENT.map((item) => {
              const selected = item.id === equipment;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setEquipment(item.id)}
                  style={[styles.chip, selected && styles.chipOn]}
                >
                  <ThemedText type="small" style={selected ? styles.white : styles.meta}>
                    {item.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.header}>
            <ThemedText type="small" style={styles.meta}>
              Muscles
            </ThemedText>
            <ThemedText type="small" style={total === 100 ? styles.white : styles.meta}>
              {Number.isInteger(total) ? total : total.toFixed(1)}%
            </ThemedText>
          </View>
          {shares.map((share, index) => (
            <View key={`${share.muscleId}-${index}`} style={styles.share}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wrap}>
                {CUSTOM_MUSCLE_TARGETS.map((muscle) => {
                  const selected = muscle.id === share.muscleId;
                  return (
                    <Pressable
                      key={muscle.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => updateShare(index, { muscleId: muscle.id })}
                      style={[styles.chip, selected && styles.chipOn]}
                    >
                      <ThemedText type="small" style={selected ? styles.white : styles.meta}>
                        {muscle.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <TextInput
                value={share.percent}
                onChangeText={(value) => {
                  if (/^\d*\.?\d{0,1}$/.test(value)) updateShare(index, { percent: value });
                }}
                keyboardType="decimal-pad"
                placeholder={index === 0 ? "70" : "30"}
                placeholderTextColor="#71717A"
                accessibilityLabel={`Percent for muscle ${index + 1}`}
                style={styles.percent}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove muscle ${index + 1}`}
                onPress={() => setShares((current) => current.filter((_, position) => position !== index))}
              >
                <ThemedText style={styles.meta}>Remove</ThemedText>
              </Pressable>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => setShares((current) => [...current, { muscleId: "triceps", percent: "" }])}
          >
            <ThemedText type="small" style={styles.white}>
              Add muscle
            </ThemedText>
          </Pressable>
          {message ? (
            <ThemedText type="small" style={styles.white}>
              {message}
            </ThemedText>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save custom exercise"
            disabled={saving}
            onPress={() => void save()}
            style={[styles.save, saving && styles.saveOff]}
          >
            <ThemedText style={styles.saveLabel}>{saving ? "Saving" : "Save exercise"}</ThemedText>
          </Pressable>
          {saved.map((exercise) => (
            <View key={exercise.id} style={styles.savedRow}>
              <View style={styles.savedCopy}>
                <ThemedText type="smallBold" style={styles.white}>
                  {exercise.name}
                </ThemedText>
                <ThemedText type="small" style={styles.meta}>
                  {customExerciseSummary(exercise)}
                </ThemedText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${exercise.name}`} onPress={() => void remove(exercise.id)}>
                <ThemedText type="small" style={styles.meta}>
                  Remove
                </ThemedText>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      </Modal>
    </>
  );

  function updateShare(index: number, patch: Partial<ShareDraft>) {
    setShares((current) => current.map((share, position) => (position === index ? { ...share, ...patch } : share)));
  }
}

const styles = StyleSheet.create({
  trigger: {
    alignSelf: "flex-start",
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    borderWidth: 1,
    borderColor: "#27272A",
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  screen: {
    flex: 1,
    backgroundColor: "#000000",
    paddingHorizontal: Spacing.four,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.three,
  },
  white: {
    color: "#FFFFFF",
  },
  meta: {
    color: "#A1A1AA",
    marginBottom: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderColor: "#FFFFFF",
    color: "#FFFFFF",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 18,
    marginBottom: Spacing.three,
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#27272A",
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  chipOn: {
    borderColor: "#FFFFFF",
  },
  share: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  percent: {
    borderWidth: 1,
    borderColor: "#FFFFFF",
    color: "#FFFFFF",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 18,
    width: 96,
  },
  save: {
    marginTop: Spacing.three,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    paddingVertical: Spacing.three,
  },
  saveOff: {
    opacity: 0.4,
  },
  saveLabel: {
    color: "#000000",
  },
  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  savedCopy: {
    flex: 1,
    gap: Spacing.one,
  },
});
