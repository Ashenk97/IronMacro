import { brand } from "@ironmacro/config";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Typography } from "@/components/typography";
import { Spacing } from "@/constants/theme";
import { lightImpact } from "@/lib/haptics";
import { SUPPLEMENT_STACK } from "@/lib/nutrition";
import { loadSupplementTaken, toggleSupplementTaken } from "@/lib/supplement-day";

export function SupplementSheet() {
  const insets = useSafeAreaInsets();
  const [taken, setTaken] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    void loadSupplementTaken().then((slugs) => {
      if (active) setTaken(slugs);
    });
    return () => {
      active = false;
    };
  }, []);

  function close() {
    router.replace("/macros");
  }

  function toggle(slug: string) {
    lightImpact();
    setTaken((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
    void toggleSupplementTaken(slug).catch(() => {
      void loadSupplementTaken().then(setTaken);
    });
  }

  return (
    <Modal visible animationType="slide" transparent statusBarTranslucent onRequestClose={close}>
      <View style={styles.fill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close daily supplements" onPress={close} style={styles.backdrop} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}>
          <View style={styles.handle} />
          <Typography variant="label" themeColor="textSecondary">
            Daily supplements
          </Typography>
          {SUPPLEMENT_STACK.map((item) => {
            const checked = taken.has(item.slug);
            return (
              <Pressable
                key={item.slug}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={item.name}
                onPress={() => toggle(item.slug)}
                style={[styles.row, checked && styles.rowOn]}
              >
                <ThemedText type="smallBold">{checked ? "Taken" : "Not taken"} · {item.name}</ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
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
    gap: Spacing.two,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3F3F46",
    marginBottom: Spacing.two,
  },
  row: {
    borderWidth: 1,
    borderColor: brand.color.hairlineStrong,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  rowOn: {
    borderColor: brand.color.accent,
  },
});
