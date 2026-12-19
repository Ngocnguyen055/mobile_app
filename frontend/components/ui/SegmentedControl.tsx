import { Pressable, StyleSheet, Text, View } from "react-native";

import { useLanguage, useUiCopy } from "../../services/language.ts";
import { colors, radius, spacing } from "../../styles/theme.ts";
import { styles } from "../../styles/app.ts";

export default function SegmentedControl<T extends string>({ options, value, onChange, label, unreadOptions }: {
  options: ReadonlyArray<readonly [T, string, number?]>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  unreadOptions?: ReadonlySet<T>;
}) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={s.track}>
      {options.map(([option, title, count]) => {
        const selected = option === value;
        const unread = unreadOptions?.has(option);
        return (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={unread ? uiCopy(title) + t(", có tin nhắn chưa xem", ", unread messages") : undefined}
            onPress={() => onChange(option)}
            style={({ pressed }) => [s.item, selected && s.selected, pressed && s.pressed]}
          >
            <View style={s.labelRow}>
              <Text style={[s.label, selected && s.selectedLabel]}>{uiCopy(title)}{count ? ` (${count})` : ""}</Text>
              {unread && <View style={styles.chatUnreadDot} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: "row",
    padding: 3,
    gap: 3,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.control,
  },
  item: {
    flex: 1,
    minHeight: spacing.control,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 3,
    paddingVertical: 6,
  },
  selected: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  pressed: { opacity: 0.72 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { color: colors.textSoft, flexShrink: 1, fontSize: 13, fontWeight: "600", textAlign: "center" },
  selectedLabel: { color: colors.primaryDark, fontWeight: "800" },
});
