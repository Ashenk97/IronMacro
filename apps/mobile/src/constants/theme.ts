/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import "@/global.css";

import { Platform, type ViewStyle } from "react-native";

import { AppFonts } from "@/constants/typography";

export const Colors = {
  light: {
    text: "#000000",
    background: "#ffffff",
    surface: "#F0F0F3",
    border: "#E4E4E7",
    /** Blueprint hairline for empty-state SVG strokes */
    hairline: "#27272A",
    /** Sole vibrant accent — status dots only in empty illustrations */
    accent: "#466EFF",
    backgroundElement: "#F0F0F3",
    backgroundSelected: "#E0E1E6",
    textSecondary: "#60646C",
  },
  dark: {
    /** Off-white body text on true black to cut OLED glare */
    text: "#E6E6E6",
    background: "#000000",
    surface: "#0A0A0A",
    border: "#1A1A1A",
    hairline: "#27272A",
    accent: "#466EFF",
    backgroundElement: "#0A0A0A",
    backgroundSelected: "#1A1A1A",
    textSecondary: "#A3A3A3",
  },
} as const;

export type ThemePalette = (typeof Colors)[keyof typeof Colors];
export type ThemeColor = keyof ThemePalette;

/** Elevated list rows and cards: surface fill with a 1px edge, no shadow. */
export function elevatedSurface(colors: ThemePalette): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  };
}

export const Fonts = {
  ...AppFonts,
  serif: Platform.select({ ios: "ui-serif", web: "var(--font-serif)", default: "serif" })!,
  rounded: Platform.select({
    ios: "ui-rounded",
    web: "var(--font-rounded)",
    default: AppFonts.sans.medium,
  })!,
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
