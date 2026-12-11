import { Column, Row, Text } from "@expo/ui/jetpack-compose";
import { background, fillMaxSize, paddingAll } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";

type StackWidgetProps = {
  status: string;
  split: string;
  week: string;
};

const StackWidget = (props: StackWidgetProps) => {
  "widget";
  const figure = { fontFamily: "monospace" as const, fontSize: 28, fontWeight: "500" as const };
  const split = { fontFamily: "monospace" as const, fontSize: 18, fontWeight: "500" as const };
  const unit = { fontFamily: "monospace" as const, fontSize: 11, fontWeight: "500" as const };
  return (
    <Row
      horizontalArrangement="spaceEvenly"
      verticalAlignment="center"
      modifiers={[fillMaxSize(), background("#000000"), paddingAll(14)]}
    >
      <Column horizontalAlignment="start">
        <Text color="#E6E6E6" style={figure}>
          {props.status}
        </Text>
        <Text color="#A3A3A3" style={unit}>
          TAKEN
        </Text>
      </Column>
      <Column horizontalAlignment="start">
        <Text color="#A3A3A3" style={unit}>
          NEXT
        </Text>
        <Text color="#E6E6E6" style={split}>
          {props.split}
        </Text>
        <Text color="#A3A3A3" style={unit}>
          {props.week}
        </Text>
      </Column>
    </Row>
  );
};

export default createWidget("StackWidget", StackWidget, {
  status: "0/7",
  split: "MON · PUSH",
  week: "WEEK 1",
});
