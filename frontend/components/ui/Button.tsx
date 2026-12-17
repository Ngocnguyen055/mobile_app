import { Pressable, Text } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  quiet?: boolean;
  icon?: IconName;
  destructive?: boolean;
};

export default function Button({
  label,
  onPress,
  disabled = false,
  secondary = false,
  quiet = false,
  icon,
  destructive = false,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        quiet && styles.quietButton,
        destructive && styles.destructiveButton,
        pressed && styles.pressed,
        disabled && styles.disabledButton,
      ]}
    >
      {icon && <Icon name={icon} size={16} color={disabled ? colors.textSoft : destructive ? colors.dangerDark : quiet ? colors.primaryDark : secondary ? colors.text : colors.onAccent} />}
      <Text
        style={[styles.buttonText, secondary && styles.secondaryButtonText, quiet && styles.quietButtonText, destructive && styles.destructiveButtonText, disabled && styles.disabledButtonText]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
