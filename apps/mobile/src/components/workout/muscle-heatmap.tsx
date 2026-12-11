import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";

import { FigurePairSkeleton, Skeleton } from "@/components/skeleton";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { loadMobileMuscleHeat } from "@/lib/muscle-heat";
import {
  BACK_FIGURE,
  FRONT_FIGURE,
  heatFill,
  regionHeat,
  type MuscleFigure,
  type WeeklyMuscleHeat,
} from "@ironmacro/db";

const REST_FILL = "#d6d3d1";

export function MuscleHeatmap({ revision = 0 }: { revision?: number }) {
  const [heat, setHeat] = useState<WeeklyMuscleHeat | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadMobileMuscleHeat()
      .then((result) => {
        if (cancelled) return;
        setHeat(result.heat);
        setNotice(result.notice);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setNotice(error instanceof Error ? error.message : "Could not load training volume.");
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const active = heat && selected ? regionHeat(heat, selected) : null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">Muscle heatmap</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Past 7 days. Light yellow is low volume and deep red is the maximum.
      </ThemedText>
      {heat ? (
        <ThemedText type="small" themeColor="textSecondary">
          {heat.start} to {heat.end} · {formatKg(heat.total)} kg
        </ThemedText>
      ) : notice ? null : (
        <Skeleton style={{ width: 180, height: 14, borderRadius: 6 }} />
      )}
      {notice ? (
        <ThemedText type="small" themeColor="textSecondary">
          {notice}
        </ThemedText>
      ) : null}

      {heat ? (
        <View style={styles.figures}>
          <Figure
            title="Front"
            figure={FRONT_FIGURE}
            heat={heat}
            selected={selected}
            onSelect={(id) => setSelected((current) => (current === id ? null : id))}
          />
          <Figure
            title="Back"
            figure={BACK_FIGURE}
            heat={heat}
            selected={selected}
            onSelect={(id) => setSelected((current) => (current === id ? null : id))}
          />
        </View>
      ) : notice ? null : (
        <FigurePairSkeleton />
      )}

      <View style={styles.scale} accessibilityElementsHidden>
        {Array.from({ length: 12 }, (_, index) => (
          <View key={index} style={[styles.scaleStep, { backgroundColor: heatFill(index + 1, 12) }]} />
        ))}
      </View>
      <View style={styles.scaleLabels}>
        <ThemedText type="small" themeColor="textSecondary">
          Low volume
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Maximum volume
        </ThemedText>
      </View>
      <ThemedText type="small">
        {active ? `${active.label} · ${formatKg(active.volume)} kg` : "Press a muscle to see its volume."}
      </ThemedText>
    </View>
  );
}

function Figure({
  title,
  figure,
  heat,
  selected,
  onSelect,
}: {
  title: string;
  figure: MuscleFigure;
  heat: WeeklyMuscleHeat;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={styles.figure}>
      <ThemedText type="small">{title}</ThemedText>
      <Svg viewBox={figure.viewBox} width={140} height={280} accessibilityLabel={`${title} muscles`}>
        <Path d={figure.outline} fill="#fafaf9" stroke="#d6d3d1" strokeWidth={1} />
        {figure.regions.map((region) => {
          const tracked = regionHeat(heat, region.id);
          const fill = tracked?.fill ?? REST_FILL;
          const active = selected === region.id;
          if (!tracked) {
            return region.paths.map((d, index) => (
              <Path key={`${region.id}-${index}`} d={d} fill={REST_FILL} />
            ));
          }
          return (
            <G
              key={region.id}
              accessibilityRole="button"
              accessibilityLabel={`${tracked.label}, ${formatKg(tracked.volume)} kilograms`}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(region.id)}
            >
              {region.paths.map((d, index) => (
                <Path
                  key={`${region.id}-${index}`}
                  d={d}
                  fill={fill}
                  stroke={active ? "#1c1917" : "#a8a29e"}
                  strokeWidth={active ? 2.5 : 0.8}
                />
              ))}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

function formatKg(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  figures: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.three,
  },
  figure: {
    alignItems: "center",
    gap: Spacing.one,
  },
  scale: {
    flexDirection: "row",
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
    maxWidth: 280,
  },
  scaleStep: {
    flex: 1,
  },
  scaleLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 280,
  },
});
