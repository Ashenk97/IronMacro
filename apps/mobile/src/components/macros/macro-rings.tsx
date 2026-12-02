import { formatMacro, MACRO_COLORS, type DailyMacros } from "@ironmacro/db";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedProps,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { Measure } from "@/components/measure";
import { AppFonts, FontScaleCap } from "@/constants/typography";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

const SIZE = 260;
const CENTER = SIZE / 2;
const STROKE = 12;

const RINGS = [
  { key: "protein" as const, unit: "g protein", radius: 108, color: MACRO_COLORS.protein },
  { key: "carbs" as const, unit: "g carbs", radius: 88, color: MACRO_COLORS.carbs },
  { key: "fat" as const, unit: "g fat", radius: 68, color: MACRO_COLORS.fat },
];

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function MacroRings({ summary }: { summary: DailyMacros }) {
  const theme = useTheme();
  const label = `Calories ${formatMacro(summary.calories.consumed)} of ${formatMacro(summary.calories.target)}. Protein ${Math.round(summary.protein.ratio * 100)} percent. Carbs ${Math.round(summary.carbs.ratio * 100)} percent. Fat ${Math.round(summary.fat.ratio * 100)} percent.`;

  return (
    <View style={styles.wrap}>
      <View style={styles.gauge} accessibilityLabel={label}>
        <Svg width={SIZE} height={SIZE}>
          {RINGS.map((ring) => (
            <ProgressRing key={ring.key} radius={ring.radius} color={ring.color} fill={summary[ring.key].fill} />
          ))}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <AnimatedCalories value={summary.calories.consumed} />
          <Measure value={formatMacro(summary.calories.target)} unit="kcal target" size="sm" />
        </View>
      </View>
      {RINGS.map((ring) => {
        const item = summary[ring.key];
        return (
          <View key={ring.key} style={styles.legend}>
            <View style={[styles.dot, { backgroundColor: ring.color }]} />
            <Text
              maxFontSizeMultiplier={FontScaleCap.numeric}
              style={[styles.figureMd, { color: theme.text, fontFamily: AppFonts.mono.bold }]}
            >
              {formatMacro(item.consumed)}
            </Text>
            <Text
              maxFontSizeMultiplier={FontScaleCap.compact}
              style={[styles.unit, { color: theme.textSecondary, fontFamily: AppFonts.sans.semiBold }]}
            >
              /
            </Text>
            <Text
              maxFontSizeMultiplier={FontScaleCap.numeric}
              style={[styles.figureMd, { color: theme.text, fontFamily: AppFonts.mono.bold }]}
            >
              {formatMacro(item.target)}
            </Text>
            <Text
              maxFontSizeMultiplier={FontScaleCap.compact}
              style={[styles.unit, { color: theme.textSecondary, fontFamily: AppFonts.sans.semiBold }]}
            >
              {ring.unit}
            </Text>
            <Text
              maxFontSizeMultiplier={FontScaleCap.numeric}
              style={[styles.figureSm, { color: theme.textSecondary, fontFamily: AppFonts.mono.bold }]}
            >
              {Math.round(item.ratio * 100)}
            </Text>
            <Text
              maxFontSizeMultiplier={FontScaleCap.compact}
              style={[styles.unit, { color: theme.textSecondary, fontFamily: AppFonts.sans.semiBold }]}
            >
              %
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function ProgressRing({ radius, color, fill }: { radius: number; color: string; fill: number }) {
  const circumference = 2 * Math.PI * radius;
  const offset = useSharedValue(circumference);
  const [live, setLive] = useState(false);

  useEffect(() => {
    setLive(true);
  }, []);

  useEffect(() => {
    offset.value = withTiming(circumference * (1 - fill), { duration: 700 });
  }, [circumference, fill, offset]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: offset.value,
  }));

  const arc = {
    cx: CENTER,
    cy: CENTER,
    r: radius,
    stroke: color,
    strokeWidth: STROKE,
    fill: "none" as const,
    strokeLinecap: "round" as const,
    strokeDasharray: `${circumference} ${circumference}`,
    transform: `rotate(-90 ${CENTER} ${CENTER})`,
  };

  return (
    <>
      <Circle cx={CENTER} cy={CENTER} r={radius} stroke="#d6d3d1" strokeWidth={STROKE} fill="none" />
      {live ? (
        <AnimatedCircle {...arc} animatedProps={animatedProps} />
      ) : (
        <Circle {...arc} strokeDashoffset={circumference} />
      )}
    </>
  );
}

function AnimatedCalories({ value }: { value: number }) {
  const shared = useSharedValue(0);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    shared.value = withTiming(value, { duration: 700 });
  }, [shared, value]);

  useAnimatedReaction(
    () => Math.round(shared.value),
    (next, previous) => {
      if (next !== previous) runOnJS(setShown)(next);
    },
  );

  return <Measure value={shown} unit="kcal" size="lg" />;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: Spacing.two,
  },
  gauge: {
    width: SIZE,
    height: SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    position: "absolute",
    alignItems: "center",
    gap: Spacing.one,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 6,
    rowGap: 2,
    alignSelf: "stretch",
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    alignSelf: "center",
    marginRight: 2,
  },
  figureMd: {
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.6,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  figureSm: {
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.4,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontWeight: "600",
  },
});
