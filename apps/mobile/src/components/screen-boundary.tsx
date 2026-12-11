import { Component, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AppFonts } from "@/constants/typography";

/** One screen can fail without taking the tab shell down. */
export function withScreenBoundary<P extends object>(Screen: (props: P) => ReactNode) {
  return function BoundedScreen(props: P) {
    return (
      <ScreenBoundary>
        <Screen {...props} />
      </ScreenBoundary>
    );
  };
}

export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.screen}>
        <Text style={styles.label}>MODULE SYNC INTERRUPTED</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry"
          onPress={() => this.setState({ failed: false })}
          style={styles.retry}
        >
          <Text style={styles.retryLabel}>RETRY</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 24,
  },
  label: {
    color: "#A3A3A3",
    fontFamily: AppFonts.sans.medium,
    fontSize: 11,
    letterSpacing: 1.6,
  },
  retry: {
    borderWidth: 1,
    borderColor: "#27272A",
    backgroundColor: "transparent",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  retryLabel: {
    color: "#D4D4D8",
    fontFamily: AppFonts.sans.medium,
    fontSize: 11,
    letterSpacing: 1.4,
  },
});
