import { Pressable, StyleSheet, Text, View } from "react-native";

import { useUiCopy } from "../../services/language.ts";
import { colors, radius, spacing } from "../../styles/theme.ts";

export default function SegmentedControl<T extends string>({ options, value, onChange, label }: {
  options: ReadonlyArray<readonly [T, string, number?]>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const uiCopy = useUiCopy();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={s.track}>
      {options.map(([option, title, count]) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option)}
            style={({ pressed }) => [s.item, selected && s.selected, pressed && s.pressed]}
          >
            <Text style={[s.label, selected && s.selectedLabel]}>{uiCopy(title)}{count ? ` (${count})` : ""}</Text>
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
  label: { color: colors.textSoft, fontSize: 13, fontWeight: "600", textAlign: "center" },
  selectedLabel: { color: colors.primaryDark, fontWeight: "800" },
});
