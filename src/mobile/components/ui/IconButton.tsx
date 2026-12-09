import { ActivityIndicator, Pressable, StyleSheet } from "react-native";

import { colors, radius, spacing } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";

export default function IconButton({ icon, label, onPress, busy, dark, disabled = false }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  busy?: boolean;
  dark?: boolean;
  disabled?: boolean;
}) {
  const color = dark ? colors.onWorkspace : colors.primaryDark;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [s.button, dark && s.dark, disabled && s.disabled, pressed && s.pressed]}
    >
      {busy ? <ActivityIndicator color={color} /> : <Icon name={icon} color={color} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: spacing.control,
    height: spacing.control,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  dark: { backgroundColor: colors.workspaceRaised },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.72 },
});
