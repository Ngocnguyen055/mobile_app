import { useUiCopy } from "../../services/language.ts";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { styles as s } from "../../styles/projectManagement.ts";

type Props = {
  title: string;
  subtitle?: string;
  confirmLabel: string;
  busy?: boolean;
  destructive?: boolean;
  children: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function ProjectConfirmationDialog({
  title,
  subtitle,
  confirmLabel,
  busy = false,
  destructive = false,
  children,
  onCancel,
  onConfirm,
}: Props) {
  const uiCopy = useUiCopy();
  return (
    <View style={s.confirmationDialog} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={s.confirmationContent}>
        <View style={s.confirmationHeader}>
          <Text accessibilityRole="header" style={s.confirmationTitle}>{title}</Text>
          {!!subtitle && <Text style={s.text}>{subtitle}</Text>}
        </View>
        {children}
        <View style={s.confirmationActions}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onCancel}
            style={[s.button, s.confirmationButton, s.confirmationCancel, busy && s.disabled]}
          >
            <Text style={[s.buttonText, s.confirmationCancelText]}>{uiCopy("Hủy")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onConfirm}
            style={[
              s.button,
              s.confirmationButton,
              destructive && s.confirmationDanger,
              busy && s.disabled,
            ]}
          >
            <Text style={s.buttonText}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
