/**
 * Iron Macro brand source. Metadata, manifests, headers, and Android
 * display strings read this module. Package ids and the `ironmacro` scheme stay identifiers.
 */

const STROKE = 1.5;

export const brand = {
  name: "Iron Macro",
  shortName: "Iron Macro",
  monogram: "IM",
  description: "Manual training, meal prep, and supplement tracking.",
  color: {
    canvas: "#000000",
    surface: "#0A0A0A",
    hairline: "#1A1A1A",
    hairlineStrong: "#27272A",
    accent: "#3B82F6",
  },
  type: {
    ui: "Plus Jakarta Sans",
    figures: "JetBrains Mono",
    figureFeature: "tabular-nums",
  },
  logo: {
    monogram: mark("iron-macro-monogram", false),
    wordmark: mark("iron-macro-wordmark", true),
  },
  /** Tracking stays manual. These products and SDKs are out of the product. */
  prohibited: {
    llmSdks: [
      "openai",
      "@anthropic-ai/sdk",
      "@google/generative-ai",
      "@google/genai",
      "groq-sdk",
      "@mistralai/mistralai",
    ],
    wearables: [
      "HealthKit",
      "Google Fit",
      "Garmin",
      "react-native-health",
      "expo-health",
      "@kingstinct/react-native-healthkit",
    ],
  },
} as const;

export function documentTitle(section: string): string {
  return `${section} · ${brand.name}`;
}

function hexagon(cx: number, cy: number, radius: number): string {
  const points = Array.from({ length: 6 }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3;
    return `${round(cx + radius * Math.cos(angle))} ${round(cy + radius * Math.sin(angle))}`;
  });
  return `M${points[0]}L${points.slice(1).join("L")}Z`;
}

/** Two plate hexagons. The left plate's inner edge is cut through the right plate so they interlock. */
function plates(maskId: string): string {
  const left = hexagon(22, 20, 14);
  const leftHub = hexagon(22, 20, 4.5);
  const right = hexagon(40, 20, 14);
  const rightHub = hexagon(40, 20, 4.5);
  const weave = `M${round(22 + 14 * Math.cos(-Math.PI / 6))} ${round(20 + 14 * Math.sin(-Math.PI / 6))}V${round(20 + 14 * Math.sin(Math.PI / 6))}`;
  return `<defs><mask id="${maskId}" maskUnits="userSpaceOnUse"><rect width="64" height="40" fill="#fff"/><path d="${weave}" stroke="#000" stroke-width="4.5" stroke-linecap="butt"/></mask></defs><g fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linejoin="round" stroke-linecap="round"><path d="${left}"/><path d="${leftHub}"/><g mask="url(#${maskId})"><path d="${right}"/><path d="${rightHub}"/></g></g>`;
}

function mark(maskId: string, wordmark: boolean): string {
  const width = wordmark ? 280 : 64;
  const label = wordmark
    ? `<text x="76" y="26" fill="currentColor" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600" letter-spacing="2">IRON MACRO</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 40" fill="none" role="img" aria-label="${brandNamePlaceholder()}">${plates(maskId)}${label}</svg>`;
}

function brandNamePlaceholder(): string {
  return "Iron Macro";
}

function round(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}
