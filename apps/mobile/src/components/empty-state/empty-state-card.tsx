import { useEffect, useRef, useState, type ElementRef } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { EmptyStateIllustration, type EmptyScene } from "@/components/empty-state/empty-state-illustration";
import { Typography } from "@/components/typography";
import { Spacing } from "@/constants/theme";
import { AppFonts, FontScaleCap } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";

export type EmptyStateCardProps = {
  scene: EmptyScene;
  /** Geometric uppercase headline — tracking is applied in the card. */
  headline: string;
  /** Single muted sentence for the next action. */
  description: string;
  /** Ghost CTA label, e.g. "+ Add first exercise". */
  actionLabel: string;
  /** Label for the manual entry field inside the modal. */
  entryLabel: string;
  entryPlaceholder?: string;
  /** Called with the trimmed entry value; modal closes after a successful submit. */
  onSubmit: (value: string) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Unified empty panel: illustration + tight headline + muted cue + ghost CTA → entry modal.
 */
export function EmptyStateCard({
  scene,
  headline,
  description,
  actionLabel,
  entryLabel,
  entryPlaceholder,
  onSubmit,
  style,
}: EmptyStateCardProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const inputRef = useRef<ElementRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [open]);

  function close() {
    setOpen(false);
    setValue("");
  }

  function submit() {
    const trimmed = value.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    lightImpact();
    onSubmit(trimmed);
    close();
  }

  return (
    <View style={[styles.panel, style]}>
      <EmptyStateIllustration scene={scene} label={headline} />
      <Typography variant="label" style={styles.headline}>
        {headline}
      </Typography>
      <Typography variant="body" themeColor="textSecondary" style={styles.description}>
        {description}
      </Typography>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.ghost, { opacity: pressed ? 0.6 : 1, borderColor: theme.hairline }]}
      >
        <Typography variant="label" themeColor="textSecondary" compact>
          {actionLabel}
        </Typography>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable
            accessibilityViewIsModal
            onPress={(event) => event.stopPropagation()}
            style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.hairline }]}
          >
            <Typography variant="label" themeColor="textSecondary">
              {entryLabel}
            </Typography>
            <TextInput
              ref={inputRef}
              value={value}
              onChangeText={setValue}
              placeholder={entryPlaceholder}
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel={entryLabel}
              onSubmitEditing={submit}
              returnKeyType="done"
              maxFontSizeMultiplier={FontScaleCap.body}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderBottomColor: theme.hairline,
                  fontFamily: AppFonts.sans.medium,
                },
              ]}
            />
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={close} style={styles.actionBtn}>
                <Typography variant="label" themeColor="textSecondary" compact>
                  Cancel
                </Typography>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add"
                onPress={submit}
                style={[styles.actionBtn, styles.actionPrimary, { borderColor: theme.hairline }]}
              >
                <Typography variant="label" compact>
                  Add
                </Typography>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignItems: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
  },
  headline: {
    textAlign: "center",
    letterSpacing: 1.2,
  },
  description: {
    textAlign: "center",
    maxWidth: 320,
  },
  ghost: {
    marginTop: Spacing.one,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.72)",
    paddingHorizontal: Spacing.four,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  input: {
    fontSize: 16,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: Spacing.three,
  },
  actionBtn: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  actionPrimary: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
});
