import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

import { colors, spacing } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";

export default function IconButton({ icon, label, onPress, busy, dark, disabled = false, compact = false }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  busy?: boolean;
  dark?: boolean;
  disabled?: boolean;
  /** Smaller 40pt button for crowded toolbars; hitSlop keeps a 48pt touch area. */
  compact?: boolean;
}) {
  const color = dark ? colors.onWorkspace : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={compact ? 4 : undefined}
      style={({ pressed }) => [s.button, compact && s.compact, dark && s.dark, disabled && s.disabled, pressed && s.pressed]}
    >
      {busy ? <ActivityIndicator color={color} /> : <Icon name={icon} color={color} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: spacing.control,
    height: spacing.control,
    borderRadius: spacing.control / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  compact: { width: 40, height: 40, borderRadius: 20 },
  dark: { backgroundColor: "transparent" },
  disabled: { opacity: 0.45 },
  pressed: { backgroundColor: colors.surfaceMuted },
});
