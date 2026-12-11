import { router } from "expo-router";

import { FoodBarcodeFlow } from "@/components/search/food-barcode-flow";

export default function BarcodeShortcut() {
  return <FoodBarcodeFlow open onClose={() => router.replace("/")} />;
}
