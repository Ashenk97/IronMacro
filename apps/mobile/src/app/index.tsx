import { TIME_HORIZON_LABELS, TIME_HORIZONS, useSandbox, type TimeHorizon } from "@ironmacro/db";
import { isSupabaseConfigured } from "@ironmacro/db";
import { Link, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { ScreenHeading } from "@/components/tour/screen-heading";
import { TutorialsGuides } from "@/components/tour/tutorials-guides";
import { PhysiqueMetricsCard } from "@/components/physique/physique-metrics-card";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Typography } from "@/components/typography";
import { AppFonts } from "@/constants/typography";
import { BottomTabInset, elevatedSurface, MaxContentWidth, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth-context";

const supabaseReady = isSupabaseConfigured(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

const LINKS: { href: Href; title: string; detail: string }[] = [
  { href: "/workout", title: "Workout log", detail: "Sets, heatmap, and barbell loader" },
  { href: "/macros", title: "Macros", detail: "Rings, meals, and supplements" },
  { href: "/grocery" as Href, title: "Grocery", detail: "Realtime aisle checklist" },
  { href: "/search", title: "Search", detail: "Exercises, foods, and recipes" },
];

export default function HomeScreen() {
  const theme = useTheme();
  const { email, signOut } = useAuth();
  const sandbox = useSandbox((state) => state.isSandboxMode);
  const [onboarding, setOnboarding] = useState(false);
  const [horizon, setHorizon] = useState<TimeHorizon>("7d");
  const surface = useMemo(() => elevatedSurface(theme), [theme]);

  if (onboarding) return <OnboardingWizard onClose={() => setOnboarding(false)} />;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeading>
            <View style={styles.header}>
            <Typography variant="label" themeColor="textSecondary">
              IronMacro
            </Typography>
            <View style={styles.titleRow}>
              <Typography variant="display">Dashboard</Typography>
              {sandbox ? null : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => useSandbox.getState().enterSandbox()}
                  style={styles.practice}
                >
                  <ThemedText type="small" style={styles.practiceLabel}>
                    Practice
                  </ThemedText>
                </Pressable>
              )}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {email
                ? email
                : supabaseReady
                  ? "Sign in to sync meals and sets."
                  : "Add Supabase keys in .env to sync."}
            </ThemedText>
            </View>
          </ScreenHeading>

          <View style={[styles.card, surface]}>
            <Typography variant="label" themeColor="textSecondary">
              Time horizon
            </Typography>
            <View style={styles.horizonRow}>
              {TIME_HORIZONS.map((value) => {
                const active = horizon === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setHorizon(value)}
                    style={[
                      styles.horizonChip,
                      {
                        borderColor: theme.border,
                        backgroundColor: active ? theme.text : "transparent",
                      },
                    ]}
                  >
                    <ThemedText
                      type="small"
                      style={{
                        color: active ? theme.background : theme.textSecondary,
                        fontFamily: AppFonts.mono.medium,
                        letterSpacing: 1.1,
                        textTransform: "uppercase",
                      }}
                    >
                      {TIME_HORIZON_LABELS[value]}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Horizon filters feed the web dashboard today. Mobile widgets follow next.
            </ThemedText>
          </View>

          <View style={styles.linkStack}>
            {LINKS.map((item) => (
              <Link key={item.title} href={item.href} asChild>
                <Pressable style={[styles.card, surface]}>
                  <Typography variant="title">{item.title}</Typography>
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.detail}
                  </ThemedText>
                </Pressable>
              </Link>
            ))}
          </View>

          <PhysiqueMetricsCard />

          <TutorialsGuides />

          <View style={[styles.card, surface, styles.footerCard]}>
            <Typography variant="label" themeColor="textSecondary">
              Appearance
            </Typography>
            <ThemeSwitcher />
            {email ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set your calories"
                onPress={() => setOnboarding(true)}
              >
                <ThemedText type="linkPrimary">Set your calories</ThemedText>
              </Pressable>
            ) : null}
            {email ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={() => void signOut()}>
                <ThemedText type="linkPrimary">Sign out</ThemedText>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.three,
  },
  practice: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#27272A",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  practiceLabel: {
    fontFamily: AppFonts.mono.medium,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: "#A3A3A3",
  },
  scroll: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  card: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
  horizonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.one,
  },
  horizonChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  linkStack: {
    gap: Spacing.two,
  },
  footerCard: {
    marginTop: Spacing.one,
  },
});
