import { brand } from "@ironmacro/config";
import {
  BACK_FIGURE,
  FRONT_FIGURE,
  TELEMETRY_CARD_HEIGHT,
  TELEMETRY_CARD_WIDTH,
  buildTelemetryCard,
  formatTelemetryNumber,
  regionHeat,
  stampCustomExercises,
  type MuscleFigure,
  type TelemetryCardModel,
  type TelemetryCardSet,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import ViewShot, { type ViewShotRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

import { ThemedText } from "@/components/themed-text";
import { AppFonts } from "@/constants/typography";
import { openSqliteCatalogStore } from "@/lib/catalog-cache/sqlite";
import { loadCustomExercises } from "@/lib/custom-exercises";
import { lightImpact } from "@/lib/haptics";
import type { LoggedSet } from "@/lib/workout-sync/service";

const ACCENT = brand.color.accent;
const HAIRLINE = brand.color.hairlineStrong;
const IDLE = "#18181B";

export function TelemetryExport({ sets }: { sets: readonly LoggedSet[] }) {
  const cardRef = useRef<ViewShotRef>(null);
  const capture = useRef<(() => void) | null>(null);
  const capturing = useRef(false);
  const [model, setModel] = useState<TelemetryCardModel>(() => buildTelemetryCard(toTelemetry(sets)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (capturing.current) return;
    setModel(buildTelemetryCard(toTelemetry(sets)));
  }, [sets]);

  useEffect(() => {
    const run = capture.current;
    capture.current = null;
    if (!run) return;
    const timer = setTimeout(run, 60);
    return () => clearTimeout(timer);
  }, [model]);

  if (model.workingSets === 0) return null;

  async function exportPng() {
    lightImpact();
    setBusy(true);
    setMessage(null);
    capturing.current = true;
    try {
      const enriched = await enrichSets(sets);
      const next = buildTelemetryCard(enriched);
      await new Promise<void>((resolve) => {
        capture.current = () => resolve();
        setModel(next);
      });
      const node = cardRef.current;
      if (!node) throw new Error("The export card is not ready.");
      const uri = await node.capture();
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is not available on this device.");
      }
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        UTI: "public.png",
        dialogTitle: "Export workout",
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not export the card.");
    } finally {
      capturing.current = false;
      setModel(buildTelemetryCard(toTelemetry(sets)));
      setBusy(false);
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Export PNG"
        disabled={busy}
        onPress={() => void exportPng()}
        style={styles.trigger}
      >
        <Svg width={16} height={16} viewBox="0 0 16 16">
          <Path d="M2.5 2.5 H13.5 V13.5 H2.5 Z" stroke="#FFFFFF" strokeWidth={1} fill="none" />
          <Path d="M8 4.5 V9.5" stroke="#FFFFFF" strokeWidth={1} />
          <Path d="M6 7.5 L8 9.5 L10 7.5" stroke="#FFFFFF" strokeWidth={1} fill="none" />
        </Svg>
      </Pressable>
      {message ? (
        <ThemedText type="small" style={styles.message}>
          {message}
        </ThemedText>
      ) : null}
      <View pointerEvents="none" style={styles.anchor} collapsable={false}>
        <ViewShot
          ref={cardRef}
          options={{
            format: "png",
            quality: 1,
            result: "tmpfile",
            width: TELEMETRY_CARD_WIDTH,
            height: TELEMETRY_CARD_HEIGHT,
          }}
          style={styles.card}
        >
          <CardPoster model={model} />
        </ViewShot>
      </View>
    </View>
  );
}

async function enrichSets(sets: readonly LoggedSet[]): Promise<TelemetryCardSet[]> {
  const [custom, catalog] = await Promise.all([
    loadCustomExercises().catch(() => []),
    openSqliteCatalogStore().catch(() => null),
  ]);
  const muscles = catalog
    ? await catalog.exerciseMuscles(sets.map((set) => set.exerciseId)).catch(() => new Map<number, string[]>())
    : new Map<number, string[]>();
  const base = toTelemetry(sets).map((set) => ({
    ...set,
    muscles: set.exerciseId != null ? (muscles.get(set.exerciseId) ?? []) : [],
  }));
  const stamped = stampCustomExercises(
    base.map((set) => ({
      performedOn: "2000-01-01",
      weightKg: set.weightKg,
      reps: set.reps,
      setKind: set.setKind,
      muscles: set.muscles ?? [],
      contributions: set.contributions,
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
    })),
    custom,
  );
  return base.map((set, index) => ({
    ...set,
    muscles: stamped[index]?.muscles ?? set.muscles,
    contributions: stamped[index]?.contributions,
  }));
}

function toTelemetry(sets: readonly LoggedSet[]): TelemetryCardSet[] {
  return sets.map((set) => ({
    exerciseId: set.exerciseId,
    exerciseName: set.exerciseName,
    weightKg: set.weightKg,
    reps: set.reps,
    setKind: set.setKind ?? "working",
    prBadge: set.prBadge,
  }));
}

function CardPoster({ model }: { model: TelemetryCardModel }) {
  return (
    <View style={styles.poster}>
      <View style={styles.header}>
        <PosterText size={28} tracking={4}>
          IRONMACRO
        </PosterText>
        <PosterText size={22} tracking={3} color="#A1A1AA">
          SESSION
        </PosterText>
      </View>
      <View style={styles.hairline} />
      <PosterText size={28} tracking={3} color="#A1A1AA">
        {model.dateLabel}
      </PosterText>
      <View style={styles.stats}>
        <Stat value={formatTelemetryNumber(model.tonnageKg)} unit="KG TONNAGE" />
        <Stat value={formatTelemetryNumber(model.workingSets)} unit="WORKING SETS" />
      </View>
      <View style={styles.hairline} />
      <View style={styles.figures}>
        <MiniFigure title="FRONT" figure={FRONT_FIGURE} heat={model.heat} />
        <MiniFigure title="BACK" figure={BACK_FIGURE} heat={model.heat} />
      </View>
      <View style={styles.hairline} />
      <PosterText size={18} tracking={3} color="#A1A1AA">
        PERSONAL RECORDS
      </PosterText>
      {model.badges.length > 0 ? (
        <View style={styles.badges}>
          {model.badges.map((badge) => (
            <View key={badge} style={styles.badge}>
              <PosterText size={22} tracking={2} color={ACCENT}>
                {badge}
              </PosterText>
            </View>
          ))}
        </View>
      ) : (
        <PosterText size={22} color="#A1A1AA">
          None this session
        </PosterText>
      )}
    </View>
  );
}

function Stat({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={styles.stat}>
      <PosterText size={92}>{value}</PosterText>
      <PosterText size={18} tracking={3} color="#A1A1AA">
        {unit}
      </PosterText>
    </View>
  );
}

function MiniFigure({
  title,
  figure,
  heat,
}: {
  title: string;
  figure: MuscleFigure;
  heat: WeeklyMuscleHeat;
}) {
  return (
    <View style={styles.figure}>
      <PosterText size={16} tracking={3} color="#A1A1AA">
        {title}
      </PosterText>
      <Svg viewBox={figure.viewBox} width={240} height={480}>
        <Path d={figure.outline} fill="#000000" stroke={HAIRLINE} strokeWidth={2} />
        {figure.regions.map((region) => {
          const tracked = regionHeat(heat, region.id);
          const fill = tracked && tracked.volume > 0 ? tracked.fill : IDLE;
          return region.paths.map((d, index) => (
            <Path key={`${region.id}-${index}`} d={d} fill={fill} stroke={HAIRLINE} strokeWidth={1.2} />
          ));
        })}
      </Svg>
    </View>
  );
}

function PosterText({
  children,
  size,
  color = "#FFFFFF",
  tracking = 0,
}: {
  children: string;
  size: number;
  color?: string;
  tracking?: number;
}) {
  return (
    <ThemedText
      maxFontSizeMultiplier={1}
      style={{
        color,
        fontSize: size,
        lineHeight: Math.round(size * 1.15),
        letterSpacing: tracking,
        fontFamily: AppFonts.mono.regular,
        fontVariant: ["tabular-nums"],
      }}
    >
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderColor: HAIRLINE,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  message: {
    color: "#A1A1AA",
  },
  anchor: {
    position: "absolute",
    left: -4000,
    top: 0,
    width: TELEMETRY_CARD_WIDTH,
    height: TELEMETRY_CARD_HEIGHT,
  },
  card: {
    width: TELEMETRY_CARD_WIDTH,
    height: TELEMETRY_CARD_HEIGHT,
    backgroundColor: "#000000",
    overflow: "hidden",
  },
  poster: {
    flex: 1,
    backgroundColor: "#000000",
    padding: 80,
    gap: 36,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  hairline: {
    height: 1,
    backgroundColor: HAIRLINE,
  },
  stats: {
    flexDirection: "row",
    gap: 48,
  },
  stat: {
    gap: 8,
  },
  figures: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    gap: 64,
  },
  figure: {
    alignItems: "center",
    gap: 12,
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  badge: {
    borderWidth: 1,
    borderColor: ACCENT,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});
