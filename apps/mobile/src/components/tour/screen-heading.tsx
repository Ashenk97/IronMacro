import type { MicroTourId } from "@ironmacro/db";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { TourHelpButton, TutorialsMark } from "@/components/tour/tour-help-button";
import { Spacing } from "@/constants/theme";

export function ScreenHeading({
  children,
  tours = [],
}: {
  children: ReactNode;
  tours?: readonly MicroTourId[];
}) {
  return (
    <View style={styles.row}>
      <View style={styles.copy}>{children}</View>
      <View style={styles.marks}>
        {tours.length > 0 ? tours.map((tourId) => <TourHelpButton key={tourId} tourId={tourId} />) : <TutorialsMark />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.three,
  },
  copy: {
    flex: 1,
    gap: Spacing.one,
  },
  marks: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingTop: 2,
  },
});
