import Feather from "@expo/vector-icons/Feather";
import type { ComponentProps } from "react";

import { colors } from "../../styles/theme.ts";

export type IconName = ComponentProps<typeof Feather>["name"];

export default function Icon({ name, color = colors.textSoft, size = 20 }: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  return (
    <Feather
      name={name}
      size={size}
      color={color}
      accessible={false}
      importantForAccessibility="no"
      accessibilityElementsHidden
    />
  );
}
