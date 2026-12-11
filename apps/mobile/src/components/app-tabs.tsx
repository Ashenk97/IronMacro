import { Tabs } from "expo-router/js-tabs";

import { AndroidShortcutRouter } from "@/components/shortcuts/shortcut-router";
import { QuickLogProvider } from "@/components/shell/quick-log-sheet";
import { RootTabBar } from "@/components/shell/root-tab-bar";
import { brand } from "@ironmacro/config";

const hidden = { href: null } as const;

export default function AppTabs() {
  return (
    <QuickLogProvider>
      <AndroidShortcutRouter />
      <Tabs
        tabBar={(props) => <RootTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: brand.color.canvas },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Command" }} />
        <Tabs.Screen name="workout" options={{ title: "Train" }} />
        <Tabs.Screen name="macros" options={{ title: "Fuel" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
        <Tabs.Screen name="search" options={hidden} />
        <Tabs.Screen name="grocery" options={hidden} />
        <Tabs.Screen name="quick-log" options={hidden} />
        <Tabs.Screen name="fuel" options={hidden} />
        <Tabs.Screen name="auth/callback" options={hidden} />
      </Tabs>
    </QuickLogProvider>
  );
}
