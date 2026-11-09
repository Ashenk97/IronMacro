import { useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { BLUR_PLACEHOLDER } from "@/lib/blur-placeholder";

export function BlurUp({
  uri,
  label,
  style,
}: {
  uri: string;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [loadedUri, setLoadedUri] = useState<string | null>(null);
  const opacity = useSharedValue(0);
  const ready = loadedUri === uri;
  const layer = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = ready ? withTiming(1, { duration: 480 }) : 0;
  }, [opacity, ready]);

  return (
    <View style={[styles.frame, style]}>
      <Image
        source={{ uri: BLUR_PLACEHOLDER }}
        blurRadius={18}
        accessibilityElementsHidden
        style={styles.fill}
      />
      <Animated.View style={[styles.fill, layer]} pointerEvents="none">
        <Image
          source={{ uri }}
          accessibilityLabel={label}
          onLoad={() => setLoadedUri(uri)}
          style={styles.fill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
  },
  fill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
