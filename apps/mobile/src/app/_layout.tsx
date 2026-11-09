import { DarkTheme, DefaultTheme, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthScreen } from '@/components/auth/auth-screen';
import { OAuthCallback } from '@/components/auth/oauth-callback';
import AppTabs from '@/components/app-tabs';
import { ResumeWorkout } from '@/components/workout/resume-workout';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { startSessionRecovery } from '@/lib/session-recovery/service';
import { startWorkoutSync } from '@/lib/workout-sync/service';

SplashScreen.preventAutoHideAsync();

function WorkoutSync() {
  useEffect(() => startWorkoutSync(), []);
  return null;
}

function SessionRecovery() {
  useEffect(() => startSessionRecovery(), []);
  return null;
}

function RootGate() {
  const { status, needsPasswordUpdate } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;
  if (pathname === '/auth/callback') return <OAuthCallback />;
  if (status === 'signed-out' || needsPasswordUpdate) return <AuthScreen />;

  return (
    <>
      <AnimatedSplashOverlay />
      <WorkoutSync />
      <AppTabs />
      <ResumeWorkout />
    </>
  );
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <SessionRecovery />
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <RootGate />
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
