import { DarkTheme, DefaultTheme, ThemeProvider, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useMemo, type ReactNode } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthScreen } from "@/components/auth/auth-screen";
import { ScreenBoundary } from "@/components/screen-boundary";
import { OAuthCallback } from "@/components/auth/oauth-callback";
import AppTabs from "@/components/app-tabs";
import { QuickActionGestureHost } from "@/components/quick-action-launcher";
import { ResumeWorkout } from "@/components/workout/resume-workout";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { AppThemeProvider, useAppTheme } from "@/lib/app-theme";
import { useAppFonts } from "@/lib/load-app-fonts";
import { SandboxBanner } from "@/components/sandbox-banner";
import { CleanSlateSheet } from "@/components/clean-slate-sheet";
import { StarterTemplateSheet } from "@/components/starter-template-sheet";
import { MobileTourRoot } from "@/components/tour/mobile-core-tour";
import { startSessionRecovery } from "@/lib/session-recovery/service";
import { refreshHomeWidgets } from "@/lib/widgets/refresh";
import { startWorkoutSync } from "@/lib/workout-sync/service";

SplashScreen.preventAutoHideAsync();

function WorkoutSync() {
  useEffect(() => startWorkoutSync(), []);
  return null;
}

function SessionRecovery() {
  useEffect(() => startSessionRecovery(), []);
  return null;
}

function WidgetSync() {
  const { status } = useAuth();
  useEffect(() => {
    if (status === "loading") return;
    void refreshHomeWidgets();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshHomeWidgets();
    });
    return () => subscription.remove();
  }, [status]);
  return null;
}

function RootGate() {
  const { status, needsPasswordUpdate } = useAuth();
  const pathname = usePathname();
  const [fontsLoaded, fontError] = useAppFonts();
  const fontsReady = fontsLoaded || fontError != null;
  const authReady = status !== "loading";

  useEffect(() => {
    if (fontsReady && authReady) void SplashScreen.hideAsync();
  }, [fontsReady, authReady]);

  if (!fontsReady || !authReady) return null;
  if (pathname === "/auth/callback") return <OAuthCallback />;
  if (status === "signed-out" || needsPasswordUpdate) {
    return (
      <ScreenBoundary>
        <AuthScreen />
      </ScreenBoundary>
    );
  }

  return (
    <QuickActionGestureHost>
      <AnimatedSplashOverlay />
      <WorkoutSync />
      <SandboxBanner />
      <AppTabs />
      <ResumeWorkout />
      <StarterTemplateSheet />
      <CleanSlateSheet />
    </QuickActionGestureHost>
  );
}

function NavigationTheme({ children }: { children: ReactNode }) {
  const { scheme, colors } = useAppTheme();
  const value = useMemo(
    () =>
      scheme === "dark"
        ? {
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: colors.background,
              card: colors.surface,
              text: colors.text,
              border: colors.border,
            },
          }
        : {
            ...DefaultTheme,
            colors: {
              ...DefaultTheme.colors,
              background: colors.background,
              card: colors.surface,
              text: colors.text,
              border: colors.border,
            },
          },
    [scheme, colors],
  );

  return <ThemeProvider value={value}>{children}</ThemeProvider>;
}

export default function TabLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000000" }}>
      <AppThemeProvider>
        <AuthProvider>
          <SessionRecovery />
          <WidgetSync />
          <MobileTourRoot>
            <NavigationTheme>
              <RootGate />
            </NavigationTheme>
          </MobileTourRoot>
        </AuthProvider>
      </AppThemeProvider>
    </GestureHandlerRootView>
  );
}
