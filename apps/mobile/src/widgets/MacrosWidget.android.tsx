import { Column, Row, Text } from "@expo/ui/jetpack-compose";
import { background, fillMaxSize, paddingAll } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";

type MacroWidgetProps = {
  protein: string;
  calories: string;
};

const MacrosWidget = (props: MacroWidgetProps) => {
  "widget";
  const figure = { fontFamily: "monospace" as const, fontSize: 28, fontWeight: "500" as const };
  const unit = { fontFamily: "monospace" as const, fontSize: 11, fontWeight: "500" as const };
  return (
    <Row
      horizontalArrangement="spaceEvenly"
      verticalAlignment="center"
      modifiers={[fillMaxSize(), background("#000000"), paddingAll(14)]}
    >
      <Column horizontalAlignment="start">
        <Text color="#E6E6E6" style={figure}>
          {props.protein}
        </Text>
        <Text color="#A3A3A3" style={unit}>
          G
        </Text>
      </Column>
      <Column horizontalAlignment="start">
        <Text color="#E6E6E6" style={figure}>
          {props.calories}
        </Text>
        <Text color="#A3A3A3" style={unit}>
          KCAL
        </Text>
      </Column>
    </Row>
  );
};

export default createWidget("MacrosWidget", MacrosWidget, { protein: "160", calories: "2200" });
