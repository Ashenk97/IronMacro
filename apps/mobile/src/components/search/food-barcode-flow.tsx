import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { barcodeNotice, normalizeBarcode, scaleFoodGrams } from "@/lib/catalog-cache/barcode";
import { lookupFoodByBarcode } from "@/lib/catalog-cache/service";
import type { BarcodedFood } from "@/lib/catalog-cache/types";
import { lightImpact, successNotification } from "@/lib/haptics";
import { addMealLog, type FoodChoice } from "@/lib/meal-logs";
import { localDateISO } from "@/lib/nutrition";

const FOOD_BARCODE_TYPES = new Set(["ean13", "ean8", "upc_a", "upc_e"]);
const ARM = 28;

export function FoodBarcodeFlow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [food, setFood] = useState<BarcodedFood | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFood(null);
      setNotice(null);
    }
  }, [open]);

  return (
    <>
      <BarcodeScanner
        visible={open && food === null}
        notice={notice}
        onClose={onClose}
        onNotice={setNotice}
        onFound={(found) => {
          setNotice(null);
          setFood(found);
        }}
      />
      <GramSheet food={open ? food : null} onClose={onClose} />
    </>
  );
}

function BarcodeScanner({
  visible,
  notice,
  onClose,
  onNotice,
  onFound,
}: {
  visible: boolean;
  notice: string | null;
  onClose: () => void;
  onNotice: (message: string) => void;
  onFound: (food: BarcodedFood) => void;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const lastCode = useRef<string | null>(null);
  const busy = useRef(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  useEffect(() => {
    if (!visible) return;
    lastCode.current = null;
    busy.current = false;
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS === "web" || !permission || permission.granted || !permission.canAskAgain) return;
    void requestPermission();
  }, [permission, requestPermission, visible]);

  async function onScan(result: BarcodeScanningResult) {
    const type = result.type.toLowerCase();
    if (!FOOD_BARCODE_TYPES.has(type)) return;
    const code = normalizeBarcode(result.data);
    if (!code || busy.current || lastCode.current === code) return;
    lastCode.current = code;
    busy.current = true;
    lightImpact();
    try {
      const lookup = await lookupFoodByBarcode(result.data);
      if (!visibleRef.current) return;
      if (lookup.status === "found") onFound(lookup.food);
      else if (lookup.status !== "invalid") onNotice(barcodeNotice(lookup.status));
    } catch (error) {
      if (visibleRef.current) onNotice(error instanceof Error ? error.message : "Could not look up that barcode.");
    } finally {
      busy.current = false;
    }
  }

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.scanner}>
        {Platform.OS === "web" ? (
          <ThemedText style={styles.webCopy}>Barcode scanning uses the phone camera.</ThemedText>
        ) : visible && permission?.granted ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              mute
              barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
              onBarcodeScanned={(result) => {
                void onScan(result);
              }}
            />
            <View pointerEvents="none" style={styles.overlay} accessibilityLabel="Barcode viewfinder">
              <View style={styles.frame}>
                <Corner edge="tl" />
                <Corner edge="tr" />
                <Corner edge="bl" />
                <Corner edge="br" />
              </View>
              <ThemedText style={notice ? styles.notice : styles.hint}>{notice ?? "UPC / EAN"}</ThemedText>
            </View>
          </>
        ) : (
          <View style={styles.permission}>
            <ThemedText style={styles.webCopy}>
              {permission === null ? "Checking camera access." : "Allow the camera to scan a food barcode."}
            </ThemedText>
            {permission && !permission.granted ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Allow camera"
                onPress={() => {
                  void requestPermission();
                }}
                style={styles.allow}
              >
                <ThemedText style={styles.allowLabel}>Allow camera</ThemedText>
              </Pressable>
            ) : null}
          </View>
        )}
        <View style={[styles.topBar, { paddingTop: insets.top + Spacing.three }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close barcode scanner" onPress={onClose}>
            <ThemedText style={styles.close}>Close</ThemedText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Corner({ edge }: { edge: "tl" | "tr" | "bl" | "br" }) {
  const top = edge.startsWith("t");
  const left = edge.endsWith("l");
  const place = {
    top: top ? 0 : undefined,
    bottom: top ? undefined : 0,
    left: left ? 0 : undefined,
    right: left ? undefined : 0,
  };
  return (
    <>
      <View style={[styles.armH, place]} />
      <View style={[styles.armV, place]} />
    </>
  );
}

function GramSheet({ food, onClose }: { food: BarcodedFood | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [grams, setGrams] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setGrams("");
    setSaving(false);
    setNotice(null);
  }, [food?.id]);

  const parsed = parseGrams(grams);
  const scaled = food && parsed !== null ? scaleFoodGrams(food, parsed) : null;

  async function log() {
    if (!food || !scaled || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      await addMealLog({
        day: localDateISO(),
        mealSlot: "snack",
        food: toFoodChoice(food),
        servings: scaled.servings,
      });
      successNotification();
      onClose();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not log that food.");
      setSaving(false);
    }
  }

  return (
    <Modal visible={food !== null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.sheetHost}
      >
        <Pressable accessibilityLabel="Close gram entry" style={styles.scrim} onPress={onClose} />
        {food ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}>
            <ThemedText type="subtitle" style={styles.sheetTitle}>
              {food.name}
            </ThemedText>
            {food.brand ? (
              <ThemedText type="small" style={styles.sheetMeta}>
                {food.brand}
              </ThemedText>
            ) : null}
            <ThemedText type="small" style={styles.sheetMeta}>
              {`Serving ${figure(food.servingSize)} ${food.servingUnit}`}
            </ThemedText>
            <TextInput
              value={grams}
              onChangeText={(value) => {
                if (/^\d*\.?\d{0,1}$/.test(value)) setGrams(value);
              }}
              keyboardType="decimal-pad"
              placeholder="Grams"
              placeholderTextColor="#71717A"
              accessibilityLabel="Grams"
              autoFocus
              style={styles.grams}
            />
            {scaled ? (
              <ThemedText type="small" style={styles.preview}>
                {`${figure(scaled.calories)} kcal · ${figure(scaled.protein)} P · ${figure(scaled.carbs)} C · ${figure(scaled.fat)} F`}
              </ThemedText>
            ) : (
              <ThemedText type="small" style={styles.sheetMeta}>
                Enter the weight to scale the serving.
              </ThemedText>
            )}
            {notice ? (
              <ThemedText type="small" style={styles.preview}>
                {notice}
              </ThemedText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log food"
              disabled={!scaled || saving}
              onPress={() => {
                void log();
              }}
              style={[styles.log, (!scaled || saving) && styles.logOff]}
            >
              <ThemedText style={styles.logLabel}>{saving ? "Logging" : "Log"}</ThemedText>
            </Pressable>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function toFoodChoice(food: BarcodedFood): FoodChoice {
  return {
    id: food.id,
    name: food.name,
    brand: food.brand,
    servingSize: food.servingSize,
    servingUnit: food.servingUnit,
    calories: food.calories,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
  };
}

function parseGrams(value: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const grams = Number(value);
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

function figure(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const styles = StyleSheet.create({
  scanner: {
    flex: 1,
    backgroundColor: "#000000",
  },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.four,
  },
  frame: {
    width: 240,
    height: 148,
  },
  armH: {
    position: "absolute",
    width: ARM,
    height: 1,
    backgroundColor: "#FFFFFF",
  },
  armV: {
    position: "absolute",
    width: 1,
    height: ARM,
    backgroundColor: "#FFFFFF",
  },
  hint: {
    color: "#FFFFFF",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  notice: {
    color: "#FFFFFF",
    textAlign: "center",
    paddingHorizontal: Spacing.four,
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.four,
  },
  close: {
    color: "#FFFFFF",
  },
  permission: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  webCopy: {
    color: "#FFFFFF",
    textAlign: "center",
  },
  allow: {
    borderWidth: 1,
    borderColor: "#FFFFFF",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  allowLabel: {
    color: "#FFFFFF",
  },
  sheetHost: {
    flex: 1,
    justifyContent: "flex-end",
  },
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    backgroundColor: "#000000",
    borderTopWidth: 1,
    borderColor: "#27272A",
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.two,
  },
  sheetTitle: {
    color: "#FFFFFF",
  },
  sheetMeta: {
    color: "#A1A1AA",
  },
  grams: {
    marginTop: Spacing.two,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    color: "#FFFFFF",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 28,
  },
  preview: {
    color: "#FFFFFF",
  },
  log: {
    marginTop: Spacing.two,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    paddingVertical: Spacing.three,
  },
  logOff: {
    opacity: 0.35,
  },
  logLabel: {
    color: "#000000",
  },
});
