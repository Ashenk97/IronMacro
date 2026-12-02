import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

export function lightImpact(): void {
  if (Platform.OS === "web") return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export function mediumImpact(): void {
  if (Platform.OS === "web") return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

export function selectionTick(): void {
  if (Platform.OS === "web") return;
  void Haptics.selectionAsync();
}

export function successNotification(): void {
  if (Platform.OS === "web") return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}
