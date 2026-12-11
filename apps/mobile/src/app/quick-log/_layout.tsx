import { brand } from "@ironmacro/config";
import { Stack } from "expo-router";

export default function QuickLogLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.color.canvas } }} />;
}
