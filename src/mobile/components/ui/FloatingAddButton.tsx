import { Pressable } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";

/** The one floating "create" action of a screen; sits above the scrolling content. */
export default function FloatingAddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed]}>
      <Icon name="plus" size={26} color={colors.onAccent} />
    </Pressable>
  );
}
