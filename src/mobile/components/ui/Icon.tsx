import Feather from "@expo/vector-icons/Feather";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { ComponentProps } from "react";

import { colors } from "../../styles/theme.ts";

// Extra glyphs Feather lacks, drawn from MaterialCommunityIcons.
const extraIcons = { robot: "robot-outline" } as const;

export type IconName = ComponentProps<typeof Feather>["name"] | keyof typeof extraIcons;

export default function Icon({ name, color = colors.textSoft, size = 20 }: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  const a11y = { accessible: false, importantForAccessibility: "no", accessibilityElementsHidden: true } as const;
  if (name in extraIcons) {
    return <MaterialCommunityIcons name={extraIcons[name as keyof typeof extraIcons]} size={size + 2} color={color} {...a11y} />;
  }
  return <Feather name={name as ComponentProps<typeof Feather>["name"]} size={size} color={color} {...a11y} />;
}
