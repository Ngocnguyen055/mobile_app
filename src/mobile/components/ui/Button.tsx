import React from "react";
import { Pressable, Text } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  icon?: IconName;
  destructive?: boolean;
};

export default function Button({
  label,
  onPress,
  disabled = false,
  secondary = false,
  icon,
  destructive = false,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        destructive && styles.destructiveButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon && <Icon name={icon} size={16} color={destructive ? colors.dangerDark : secondary ? colors.primaryDark : colors.onWorkspace} />}
      <Text
        style={[styles.buttonText, secondary && styles.secondaryButtonText, destructive && styles.destructiveButtonText]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
