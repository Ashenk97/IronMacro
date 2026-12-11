import { brand } from "@ironmacro/config";
import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { lightImpact } from "@/lib/haptics";
import { saveWorkoutSet } from "@/lib/workout-sync/service";

export function LogSetSheet() {
  const insets = useSafeAreaInsets();
  const focusWeight = useRef<(() => void) | null>(null);
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function close() {
    router.replace("/");
  }

  async function save() {
    const weightKg = Number(weight);
    const repCount = Number(reps);
    if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isInteger(repCount) || repCount <= 0) {
      setMessage("Enter a weight and whole reps.");
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      await saveWorkoutSet({
        exerciseId: 0,
        exerciseName: name.trim() || "Workout set",
        weightKg,
        reps: repCount,
      });
      lightImpact();
      router.replace("/workout");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save that set.");
      setPending(false);
    }
  }

  return (
    <Modal visible animationType="slide" transparent statusBarTranslucent onRequestClose={close} onShow={() => focusWeight.current?.()}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close log set" onPress={close} style={styles.backdrop} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}>
          <View style={styles.handle} />
          <Typography variant="label" themeColor="textSecondary">
            Log workout set
          </Typography>
          <Field label="Exercise" value={name} onChangeText={setName} placeholder="Barbell squat" />
          <Field
            label="Weight (kg)"
            value={weight}
            onChangeText={setWeight}
            keyboardType="decimal-pad"
            autoFocus
            onInput={(node) => {
              focusWeight.current = node;
            }}
          />
          <Field label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" />
          {message ? <ThemedText type="small" style={styles.error}>{message}</ThemedText> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save set"
            disabled={pending}
            onPress={() => void save()}
            style={[styles.save, pending && styles.disabled]}
          >
            <ThemedText type="smallBold">{pending ? "Saving…" : "Save set"}</ThemedText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoFocus,
  onInput,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: "decimal-pad" | "number-pad";
  autoFocus?: boolean;
  onInput?: (focus: (() => void) | null) => void;
}) {
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        ref={(node) => onInput?.(node ? () => node.focus() : null)}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#71717A"
        keyboardType={keyboardType}
        autoFocus={autoFocus}
        autoCorrect={false}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    backgroundColor: brand.color.canvas,
    borderTopWidth: 1,
    borderColor: brand.color.hairlineStrong,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3F3F46",
  },
  field: {
    gap: Spacing.one,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: brand.color.hairlineStrong,
    borderRadius: 10,
    backgroundColor: brand.color.canvas,
    color: "#E6E6E6",
    fontFamily: AppFonts.mono.regular,
    fontVariant: ["tabular-nums"],
    fontSize: 20,
    paddingHorizontal: Spacing.three,
  },
  error: {
    color: "#EF4444",
  },
  save: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: brand.color.accent,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  disabled: {
    opacity: 0.4,
  },
});
