import { brand } from "@ironmacro/config";
import { Stack } from "expo-router";

export default function FuelShortcutLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.color.canvas } }} />;
}
