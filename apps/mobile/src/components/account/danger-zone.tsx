import { brand } from "@ironmacro/config";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";

const PHRASE = "DELETE IRON MACRO";

export function DangerZone({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const [phrase, setPhrase] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const armed = phrase.trim() === PHRASE && !pending;

  async function purge() {
    if (phrase.trim() !== PHRASE || pending) return;
    if (!supabase) {
      setMessage("Supabase is not configured on this device.");
      return;
    }
    setPending(true);
    setMessage(null);
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setMessage("Sign in before deleting this account.");
      setPending(false);
      return;
    }
    const { error } = await supabase.functions.invoke("delete-account", {
      body: { confirmation: PHRASE },
    });
    if (error) {
      setMessage("The account was not deleted. Try again.");
      setPending(false);
      return;
    }
    await onDeleted();
  }

  return (
    <View style={styles.card} accessibilityRole="summary">
      <Typography variant="label" style={styles.danger}>
        DANGER ZONE
      </Typography>
      <ThemedText type="subtitle">Delete your account</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        This permanently deletes your workouts, meals, supplements, recipes, body measurements, and profile, then
        removes the sign-in. Shared foods and exercises stay. Type {PHRASE} to confirm.
      </ThemedText>
      <TextInput
        value={phrase}
        onChangeText={setPhrase}
        accessibilityLabel={`Type ${PHRASE} to confirm account deletion`}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        editable={!pending}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete account"
        accessibilityState={{ disabled: !armed }}
        disabled={!armed}
        onPress={() => void purge()}
        style={[styles.button, !armed && styles.buttonDisabled]}
      >
        <ThemedText type="smallBold" style={styles.danger}>
          {pending ? "Deleting…" : "Delete account"}
        </ThemedText>
      </Pressable>
      {message ? (
        <ThemedText type="small" style={styles.danger}>
          {message}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {brand.name} keeps catalog foods and exercises for every account.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
    backgroundColor: brand.color.surface,
    borderWidth: 1,
    borderColor: brand.color.hairlineStrong,
  },
  danger: {
    color: "#EF4444",
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: brand.color.hairlineStrong,
    borderRadius: 8,
    backgroundColor: brand.color.canvas,
    color: "#E6E6E6",
    fontFamily: AppFonts.mono.regular,
    fontVariant: ["tabular-nums"],
    paddingHorizontal: Spacing.three,
  },
  button: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: brand.color.hairlineStrong,
    borderRadius: 8,
    backgroundColor: "transparent",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});
