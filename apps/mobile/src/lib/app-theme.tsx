import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Colors, type ThemePalette } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export type ThemePreference = "light" | "dark" | "system";

export type AppTheme = {
  preference: ThemePreference;
  scheme: "light" | "dark";
  colors: ThemePalette;
  setPreference: (next: ThemePreference) => void;
};

const STORAGE_KEY = "ironmacro.theme-preference";

const ThemeContext = createContext<AppTheme>({
  preference: "system",
  scheme: "light",
  colors: Colors.light,
  setPreference: () => undefined,
});

function resolveScheme(preference: ThemePreference, system: string | null | undefined): "light" | "dark" {
  if (preference === "light" || preference === "dark") return preference;
  return system === "dark" ? "dark" : "light";
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");
  const opacity = useSharedValue(1);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (!active) return;
      if (stored === "light" || stored === "dark" || stored === "system") {
        setPreferenceState(stored);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const scheme = resolveScheme(preference, system);
  const colors = Colors[scheme];

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  const applyPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      if (next === preference) return;
      opacity.value = withTiming(0, { duration: 150 }, (finished) => {
        if (!finished) return;
        runOnJS(applyPreference)(next);
        opacity.value = withTiming(1, { duration: 150 });
      });
    },
    [applyPreference, opacity, preference],
  );

  const value = useMemo(
    () => ({ preference, scheme, colors, setPreference }),
    [preference, scheme, colors, setPreference],
  );
  const rootStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <ThemeContext.Provider value={value}>
      <Animated.View style={[styles.root, { backgroundColor: colors.background }, rootStyle]}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        {children}
      </Animated.View>
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
