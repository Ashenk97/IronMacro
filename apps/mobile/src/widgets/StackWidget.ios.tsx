import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  monospacedDigit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";

type StackWidgetProps = {
  status: string;
  split: string;
  week: string;
};

const StackWidget = (props: StackWidgetProps) => {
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
  const split = [
    font({ design: "monospaced", size: 18, weight: "medium" }),
    foregroundStyle("#E6E6E6"),
    monospacedDigit(),
  ];
  return (
    <HStack
      alignment="center"
      spacing={20}
      modifiers={[containerBackground("#000000", "widget"), padding({ all: 14 })]}
    >
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={figure}>{props.status}</Text>
        <Text modifiers={unit}>TAKEN</Text>
      </VStack>
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={unit}>NEXT</Text>
        <Text modifiers={split}>{props.split}</Text>
        <Text modifiers={unit}>{props.week}</Text>
      </VStack>
    </HStack>
  );
};

export default createWidget("StackWidget", StackWidget, {
  status: "0/7",
  split: "MON · PUSH",
  week: "WEEK 1",
});
