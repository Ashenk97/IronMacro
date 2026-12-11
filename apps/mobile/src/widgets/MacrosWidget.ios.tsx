import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  monospacedDigit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";

type MacroWidgetProps = {
  protein: string;
  calories: string;
};

const MacrosWidget = (props: MacroWidgetProps) => {
  "widget";
  const figure = [
    font({ design: "monospaced", size: 28, weight: "medium" }),
    foregroundStyle("#E6E6E6"),
    monospacedDigit(),
  ];
  const unit = [
    font({ design: "monospaced", size: 11, weight: "medium" }),
    foregroundStyle("#A3A3A3"),
    monospacedDigit(),
  ];
  return (
    <HStack
      alignment="center"
      spacing={16}
      modifiers={[containerBackground("#000000", "widget"), padding({ all: 14 })]}
    >
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={figure}>{props.protein}</Text>
        <Text modifiers={unit}>G</Text>
      </VStack>
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={figure}>{props.calories}</Text>
        <Text modifiers={unit}>KCAL</Text>
      </VStack>
    </HStack>
  );
};

export default createWidget("MacrosWidget", MacrosWidget, { protein: "160", calories: "2200" });
