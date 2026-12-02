import {
  formatMetricDelta,
  formatMetricValue,
  physiqueMetricViews,
  sparklinePath,
  type BodyMeasurementSample,
  type PhysiqueMetricView,
} from "@ironmacro/db";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Measure } from "@/components/measure";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { elevatedSurface, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { loadBodyMeasurements, upsertBodyMeasurement } from "@/lib/body-measurements-db";

const SPARK_WIDTH = 72;
const SPARK_HEIGHT = 24;
const SPARK_STROKE = 1.5;

export function PhysiqueMetricsCard() {
  const theme = useTheme();
  const [samples, setSamples] = useState<BodyMeasurementSample[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [bodyweight, setBodyweight] = useState("");
  const [waist, setWaist] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    const result = await loadBodyMeasurements();
    setSamples(result.samples);
    setNotice(result.notice);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const metrics = useMemo(() => {
    const list = [...samples];
    const anchor = list.reduce((latest, sample) => (sample.measuredOn > latest ? sample.measuredOn : latest), "");
    return physiqueMetricViews(list, 30, anchor || undefined);
  }, [samples]);
  const hasAny = metrics.some((metric) => metric.value != null);

  async function saveCheckIn() {
    setSaving(true);
    const result = await upsertBodyMeasurement({
      bodyweight: numberOrNull(bodyweight),
      waist: numberOrNull(waist),
    });
    setSaving(false);
    if (result.notice) {
      setNotice(result.notice);
      return;
    }
    setBodyweight("");
    setWaist("");
    await refresh();
  }

  return (
    <View style={[styles.card, elevatedSurface(theme)]}>
      <Typography variant="label" themeColor="textSecondary" style={styles.meta}>
        Physique metrics
      </Typography>
      <Typography variant="title">Body composition</Typography>
      <Typography variant="body" themeColor="textSecondary">
        {hasAny
          ? "Latest check-in with 30-day trend sparklines."
          : "Log a check-in to track weight, girths, and deltas."}
      </Typography>

      <View style={styles.grid}>
        {metrics.map((metric) => (
          <MetricCell key={metric.key} metric={metric} />
        ))}
      </View>

      <View style={styles.form}>
        <TextInput
          value={bodyweight}
          onChangeText={setBodyweight}
          placeholder="Weight kg"
          placeholderTextColor={theme.textSecondary}
          keyboardType="decimal-pad"
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <TextInput
          value={waist}
          onChangeText={setWaist}
          placeholder="Waist cm"
          placeholderTextColor={theme.textSecondary}
          keyboardType="decimal-pad"
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void saveCheckIn()}
          style={[styles.save, { borderColor: theme.border }]}
        >
          <Typography variant="label">{saving ? "Saving…" : "Save today"}</Typography>
        </Pressable>
      </View>
      {notice ? (
        <Typography variant="body" themeColor="textSecondary">
          {notice}
        </Typography>
      ) : null}
    </View>
  );
}

function MetricCell({ metric }: { metric: PhysiqueMetricView }) {
  const theme = useTheme();
  const path = sparklinePath(metric.series, SPARK_WIDTH, SPARK_HEIGHT, SPARK_STROKE);
  const delta = formatMetricDelta(metric.delta, metric.unit);

  return (
    <View style={styles.cell}>
      <View style={styles.cellHeader}>
        <Text
          style={[styles.unitLabel, { color: theme.textSecondary, fontFamily: AppFonts.sans.semiBold }]}
          maxFontSizeMultiplier={1.2}
        >
          {metric.label}
        </Text>
        {delta ? (
          <View style={[styles.delta, { borderColor: theme.border }]}>
            <Text
              style={[styles.deltaText, { color: theme.textSecondary, fontFamily: AppFonts.mono.medium }]}
              maxFontSizeMultiplier={1.15}
            >
              {delta}
            </Text>
          </View>
        ) : null}
      </View>
      <Measure
        value={metric.value == null ? "—" : formatMetricValue(metric.value)}
        unit={metric.unit}
        size="md"
        compact
      />
      <Svg
        width={SPARK_WIDTH}
        height={SPARK_HEIGHT}
        viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
        accessibilityLabel={`${metric.label} 30-day trend`}
      >
        {path ? (
          <Path
            d={path}
            stroke={theme.textSecondary}
            strokeWidth={SPARK_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : (
          <Path
            d={`M${SPARK_STROKE} ${SPARK_HEIGHT / 2} H${SPARK_WIDTH - SPARK_STROKE}`}
            stroke={theme.border}
            strokeWidth={SPARK_STROKE}
            strokeLinecap="round"
            fill="none"
          />
        )}
      </Svg>
    </View>
  );
}

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.two,
  },
  meta: {
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  grid: {
    marginTop: Spacing.two,
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: Spacing.three,
    rowGap: Spacing.four,
  },
  cell: {
    width: "46%",
    minWidth: 140,
    flexGrow: 1,
    gap: Spacing.two,
  },
  cellHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.one,
  },
  unitLabel: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    flexShrink: 1,
  },
  delta: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  deltaText: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.4,
    fontVariant: ["tabular-nums"],
  },
  form: {
    marginTop: Spacing.two,
    gap: Spacing.two,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    fontFamily: AppFonts.mono.medium,
  },
  save: {
    alignSelf: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
