import { useSandbox } from "@ironmacro/db";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppFonts } from "@/constants/typography";

export function SandboxBanner() {
  const active = useSandbox((state) => state.isSandboxMode);
  const insets = useSafeAreaInsets();
  if (!active) return null;

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
      <View style={styles.pill}>
        <Text style={styles.label}>Sandbox · Unsaved practice data</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => useSandbox.getState().exitSandbox()}
          style={styles.exit}
        >
          <Text style={styles.exitLabel}>Exit & reset</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 30,
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    backgroundColor: "#E6E6E6",
    paddingLeft: 10,
    paddingRight: 2,
    paddingVertical: 2,
  },
  label: {
    color: "#000000",
    fontFamily: AppFonts.mono.medium,
    fontSize: 10,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  exit: {
    borderRadius: 999,
    backgroundColor: "#000000",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  exitLabel: {
    color: "#E6E6E6",
    fontFamily: AppFonts.mono.medium,
    fontSize: 10,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
});
