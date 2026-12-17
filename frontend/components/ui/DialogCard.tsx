import type { PropsWithChildren } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { cardShadow, colors, radius, spacing } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";

export type DialogAction = {
  text: string;
  style?: "default" | "cancel" | "secondary" | "destructive";
  onPress?: () => void;
  icon?: IconName;
  selected?: boolean;
  detail?: string;
  section?: string;
};

export type DialogTone = "info" | "warning" | "danger";

const iconColors = {
  info: { ink: colors.primaryDark, paper: colors.primarySoft },
  warning: { ink: colors.warning, paper: colors.warningSoft },
  danger: { ink: colors.dangerDark, paper: colors.dangerSoft },
} as const;

export default function DialogCard({
  title, message, icon, tone = "info", actions, onAction, busy = false, children,
}: PropsWithChildren<{
  title: string;
  message?: string;
  icon?: IconName;
  tone?: DialogTone;
  actions: readonly DialogAction[];
  onAction?: (action: DialogAction) => void;
  busy?: boolean;
}>) {
  const { width, fontScale } = useWindowDimensions();
  const horizontal = actions.length === 2 && width >= 320 && fontScale <= 1.3;
  const { ink, paper } = iconColors[tone];

  const buttons = <View style={[s.actions, horizontal && s.horizontal]}>
    {actions.map((action, index) => {
      const secondary = action.style === "cancel" || action.style === "secondary";
      return (
        <Pressable
          key={index}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => {
            if (onAction) onAction(action);
            else action.onPress?.();
          }}
          style={({ pressed }) => [
            s.action, horizontal && s.horizontalAction, secondary && s.secondary,
              action.style === "destructive" && s.destructive, (pressed || busy) && s.pressed,
          ]}
        >
          <Text style={[s.actionText, secondary && s.secondaryText]}>{action.text}</Text>
        </Pressable>
      );
    })}
  </View>;

  return (
    <View style={s.card} accessibilityViewIsModal>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {icon && (
          <View style={[s.icon, { backgroundColor: paper }]}>
            <Icon name={icon} size={22} color={ink} />
          </View>
        )}
        <Text style={s.title} accessibilityRole="header">{title}</Text>
        {!!message && <Text style={s.message}>{message}</Text>}
        {children}
        {actions.length > 2 && buttons}
      </ScrollView>
      {actions.length <= 2 && buttons}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "100%",
    padding: 20,
    gap: 16,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...cardShadow,
  },
  scroll: { flexGrow: 0 },
  content: { gap: 8 },
  icon: {
    width: 44, height: 44, marginBottom: 4, borderRadius: radius.control,
    alignItems: "center", justifyContent: "center",
  },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
  message: { color: colors.text, fontSize: 14, lineHeight: 21 },
  actions: { gap: 10 },
  horizontal: { flexDirection: "row" },
  action: {
    minHeight: spacing.control, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.action,
    alignItems: "center", justifyContent: "center", backgroundColor: colors.primary,
  },
  horizontalAction: { flex: 1, minWidth: 0 },
  actionText: { color: colors.onAccent, fontSize: 14, fontWeight: "600", textAlign: "center" },
  secondary: { backgroundColor: "transparent" },
  secondaryText: { color: colors.text },
  destructive: { backgroundColor: colors.dangerDark },
  pressed: { opacity: 0.72 },
});
