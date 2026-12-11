import { brand } from "@ironmacro/config";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DangerZone } from "@/components/account/danger-zone";
import { withScreenBoundary } from "@/components/screen-boundary";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Typography } from "@/components/typography";
import { BottomTabInset, elevatedSurface, MaxContentWidth, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth-context";

function ProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { email, signOut } = useAuth();
  const [onboarding, setOnboarding] = useState(false);
  const surface = useMemo(() => elevatedSurface(theme), [theme]);

  if (onboarding) return <OnboardingWizard onClose={() => setOnboarding(false)} />;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + BottomTabInset + Spacing.four },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Typography variant="label" themeColor="textSecondary">
            {brand.name}
          </Typography>
          <Typography variant="display">Profile</Typography>
          <ThemedText type="small" themeColor="textSecondary">
            {email ?? "This device keeps sets and meals until you sign in."}
          </ThemedText>
        </View>

        <View style={[styles.card, surface]}>
          <Typography variant="label" themeColor="textSecondary">
            Appearance
          </Typography>
          <ThemeSwitcher />
        </View>

        {email ? (
          <View style={[styles.card, surface]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Set your calories"
              onPress={() => setOnboarding(true)}
            >
              <ThemedText type="linkPrimary">Set your calories</ThemedText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={() => void signOut()}>
              <ThemedText type="linkPrimary">Sign out</ThemedText>
            </Pressable>
          </View>
        ) : null}

        {email ? <DangerZone onDeleted={signOut} /> : null}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
});

export default withScreenBoundary(ProfileScreen);
