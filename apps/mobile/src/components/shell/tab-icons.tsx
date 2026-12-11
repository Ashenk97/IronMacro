import Svg, { Circle, Path, Rect } from "react-native-svg";

type IconProps = {
  color: string;
  size?: number;
};

const stroke = {
  fill: "none",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function CommandIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="3" width="7" height="9" rx="1" stroke={color} {...stroke} />
      <Rect x="14" y="3" width="7" height="5" rx="1" stroke={color} {...stroke} />
      <Rect x="14" y="12" width="7" height="9" rx="1" stroke={color} {...stroke} />
      <Rect x="3" y="16" width="7" height="5" rx="1" stroke={color} {...stroke} />
    </Svg>
  );
}

export function TrainIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M14.4 14.4 9.6 9.6" stroke={color} {...stroke} />
      <Path
        d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"
        stroke={color}
        {...stroke}
      />
      <Path d="m21.5 21.5-1.4-1.4" stroke={color} {...stroke} />
      <Path d="M3.9 3.9 2.5 2.5" stroke={color} {...stroke} />
      <Path
        d="m6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"
        stroke={color}
        {...stroke}
      />
    </Svg>
  );
}

export function FuelIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8" stroke={color} {...stroke} />
      <Path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7" stroke={color} {...stroke} />
      <Path d="m2.1 21.8 6.4-6.3" stroke={color} {...stroke} />
      <Path d="M19 5l-7 7" stroke={color} {...stroke} />
    </Svg>
  );
}

export function ProfileIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="8" r="5" stroke={color} {...stroke} />
      <Path d="M20 21a8 8 0 0 0-16 0" stroke={color} {...stroke} />
    </Svg>
  );
}

export function PlusIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12h14" stroke={color} {...stroke} />
      <Path d="M12 5v14" stroke={color} {...stroke} />
    </Svg>
  );
}
