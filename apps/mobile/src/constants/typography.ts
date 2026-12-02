import { Dimensions, PixelRatio } from "react-native";

/** Loaded via expo-font / @expo-google-fonts — family names match asset keys. */
export const AppFonts = {
  sans: {
    regular: "PlusJakartaSans_400Regular",
    medium: "PlusJakartaSans_500Medium",
    semiBold: "PlusJakartaSans_600SemiBold",
    bold: "PlusJakartaSans_700Bold",
  },
  mono: {
    regular: "JetBrainsMono_400Regular",
    medium: "JetBrainsMono_500Medium",
    bold: "JetBrainsMono_700Bold",
  },
} as const;

export type TypographyVariant = "display" | "title" | "body" | "label" | "numeric";

/**
 * Fluid size between min/max using viewport width, rounded to device pixels.
 * Keeps display type geometric across phone widths without exploding on tablets.
 */
export function fluidSize(min: number, preferredVw: number, max: number): number {
  const width = Dimensions.get("window").width;
  const preferred = (preferredVw / 100) * width;
  const clamped = Math.min(max, Math.max(min, preferred));
  return PixelRatio.roundToNearestPixel(clamped);
}

/** OS accessibility can grow body freely; compact chrome stays bounded. */
export const FontScaleCap = {
  /** Page heroes and titles */
  display: 1.3,
  title: 1.3,
  /** Reading copy */
  body: 1.45,
  /** Uppercase metadata */
  label: 1.25,
  /** Counters and inputs that must not reflow */
  numeric: 1.2,
  /** Fixed-height numpad keys and dense Bento cards */
  compact: 1.12,
} as const;
