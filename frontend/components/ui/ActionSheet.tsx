import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUiCopy } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import type { DialogAction } from "./DialogCard.tsx";
import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

export default function ActionSheet({ title, message, actions, onAction, onClose }: {
  title: string;
  message?: string;
  actions: readonly DialogAction[];
  onAction: (action: DialogAction) => void;
  onClose: () => void;
}) {
  const uiCopy = useUiCopy();
  const { bottom } = useSafeAreaInsets();
  return <View style={[s.sheet, { paddingBottom: Math.max(bottom, 12) }]} accessibilityViewIsModal>
    <View style={s.header}>
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
      <IconButton icon="x" label={uiCopy("Đóng")} onPress={onClose} />
    </View>
    <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled">
      {!!message && <Text style={s.message}>{message}</Text>}
      {actions.filter(({ style }) => style !== "cancel").map((action, index) => {
        const destructive = action.style === "destructive";
        const ink = destructive ? colors.danger : action.selected ? colors.primaryDark : colors.text;
        return <View key={index}>
          {!!action.section && <Text accessibilityRole="header" style={s.section}>{action.section}</Text>}
          <Pressable accessibilityRole={action.selected === undefined ? "button" : "radio"}
            accessibilityState={action.selected === undefined ? undefined : { checked: action.selected }}
            onPress={() => onAction(action)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
            {action.icon && <Icon name={action.icon} size={20} color={ink} />}
            <Text style={[s.label, { color: ink }, action.selected && s.selected]}>{action.text}</Text>
            {!!action.detail && <Text style={s.detail}>{action.detail}</Text>}
            {action.selected && <Icon name="check" size={20} color={colors.primaryDark} />}
          </Pressable>
        </View>;
      })}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  sheet: { width: "100%", maxWidth: 520, maxHeight: "88%", borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.surface, paddingHorizontal: 20 },
  handle: { alignSelf: "center", marginTop: 9, marginBottom: 4, width: 32, height: 3, borderRadius: 2, backgroundColor: colors.borderStrong },
  header: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingTop: 4 },
  title: { flex: 1, color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: "700" },
  scroll: { flexGrow: 0 },
  message: { color: colors.textSoft, fontSize: 15, lineHeight: 23, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  section: { color: colors.textSoft, fontWeight: "600", fontSize: 13, paddingTop: 14, paddingBottom: 3 },
  row: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { backgroundColor: colors.surfaceMuted },
  label: { flex: 1, fontSize: 16, lineHeight: 22 },
  selected: { fontWeight: "700" },
  detail: { fontSize: 14, color: colors.textSoft, fontVariant: ["tabular-nums"] },
});
