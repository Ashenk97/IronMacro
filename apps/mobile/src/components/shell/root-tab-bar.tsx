import { brand } from "@ironmacro/config";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppFonts } from "@/constants/typography";
import { BottomTabInset } from "@/constants/theme";
import { useQuickLog } from "@/components/shell/quick-log-sheet";

import { PRIMARY_TABS, splitPrimaryTabs, type PrimaryTabName } from "./root-nav";
import { CommandIcon, FuelIcon, PlusIcon, ProfileIcon, TrainIcon } from "./tab-icons";

const ICONS = {
  index: CommandIcon,
  workout: TrainIcon,
  macros: FuelIcon,
  profile: ProfileIcon,
} as const;

const ACTIVE = "#F4F4F5";
const IDLE = "#71717A";

export function RootTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { open } = useQuickLog();
  const [left, right] = splitPrimaryTabs(state.routes);

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {left.map((route) => (
        <TabButton
          key={route.key}
          route={route}
          focused={state.routes[state.index]?.key === route.key}
          emitter={emitter}
          navigateToTab={navigateToTab}
        />
      ))}
      <View style={styles.actionSlot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quick log"
          onPress={open}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <PlusIcon color="#000000" size={24} />
        </Pressable>
      </View>
      {right.map((route) => (
        <TabButton
          key={route.key}
          route={route}
          focused={state.routes[state.index]?.key === route.key}
          emitter={emitter}
          navigateToTab={navigateToTab}
        />
      ))}
    </View>
  );
}

function TabButton({
  route,
  focused,
  emitter,
  navigateToTab,
}: {
  route: BottomTabBarProps["state"]["routes"][number];
  focused: boolean;
  emitter: BottomTabBarProps["emitter"];
  navigateToTab: BottomTabBarProps["navigateToTab"];
}) {
  const name = route.name as PrimaryTabName;
  const tab = PRIMARY_TABS.find((item) => item.name === name);
  const Icon = ICONS[name];
  if (!tab || !Icon) return null;
  const color = focused ? ACTIVE : IDLE;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: focused }}
      onPress={() => {
        const event = emitter.emit({
          type: "tabPress",
          target: route.key,
          canPreventDefault: true,
        });
        if (!focused && !event.defaultPrevented) {
          navigateToTab(route.key);
        }
      }}
      style={styles.tab}
    >
      <Icon color={color} />
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    flexDirection: "row",
    alignItems: "center",
    minHeight: BottomTabInset,
    paddingTop: 8,
    paddingHorizontal: 6,
    backgroundColor: brand.color.canvas,
    borderTopWidth: 1,
    borderColor: brand.color.hairline,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 48,
  },
  label: {
    fontFamily: AppFonts.sans.medium,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.2,
  },
  actionSlot: {
    width: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  action: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: brand.color.accent,
  },
  actionPressed: {
    opacity: 0.86,
  },
});
