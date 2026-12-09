import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ReminderOffset } from "../../services/local.ts";
import { styles } from "../../styles/reminderSelect.ts";

export const REMINDER_OPTIONS: readonly [ReminderOffset, string][] = [
  [0, "Khi sự kiện bắt đầu"],
  [300000, "Trước 5 phút"],
  [1800000, "Trước 30 phút"],
  [3600000, "Trước 1 giờ"],
  [86400000, "Trước 1 ngày"],
  [604800000, "Trước 1 tuần"],
];

type Props = {
  disabled?: boolean;
  label?: string;
  zeroLabel?: string;
} & (
  { allowOff?: false; value: ReminderOffset; onChange: (value: ReminderOffset) => void } |
  { allowOff: true; value: ReminderOffset | null; onChange: (value: ReminderOffset | null) => void }
);

export default function ReminderSelect(props: Props) {
  const uiCopy = useUiCopy();
  const { value, disabled = false, label = uiCopy("Thời điểm thông báo"), zeroLabel = uiCopy("Khi sự kiện bắt đầu") } = props;
  const [expanded, setExpanded] = useState(false);
  const options: Array<readonly [ReminderOffset | null, string]> = REMINDER_OPTIONS.map(
    ([offset, optionLabel]) =>
      [offset, offset === 0 ? zeroLabel : uiCopy(optionLabel)] as const,
  );
  if (props.allowOff) options.push([null, uiCopy("Không nhắc")]);
  const selectedLabel =
    options.find(([offset]) => offset === value)?.[1] || zeroLabel;

  return (
    <View style={styles.container}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityState={{ expanded, disabled }}
        disabled={disabled}
        onPress={() => setExpanded((current) => !current)}
        style={[styles.trigger, disabled && styles.disabled]}
      >
        <View style={styles.clockBadge}>
          <Text style={styles.clockIcon}>◷</Text>
        </View>
        <Text style={styles.selectedText}>{selectedLabel}</Text>
        <Text style={styles.arrow}>{expanded ? "⌃" : "⌄"}</Text>
      </Pressable>
      {expanded && !disabled && (
        <View style={styles.menu}>
          {options.map(([offset, optionLabel], index) => {
            const selected = offset === value;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                key={offset ?? "off"}
                onPress={() => {
                  if (props.allowOff) props.onChange(offset);
                  else if (offset !== null) props.onChange(offset);
                  setExpanded(false);
                }}
                style={[
                  styles.option,
                  index < options.length - 1 && styles.optionBorder,
                  selected && styles.selectedOption,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    selected && styles.selectedOptionText,
                  ]}
                >
                  {optionLabel}
                </Text>
                {selected && <Text style={styles.check}>✓</Text>}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
