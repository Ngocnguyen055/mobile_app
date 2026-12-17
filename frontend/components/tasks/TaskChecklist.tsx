import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { TaskChecklistItem } from "../../../shared/taskDetails.ts";
import { useUiCopy } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import { errorMessage } from "../../utils/errors.ts";
import Icon from "../ui/Icon.tsx";

export default function TaskChecklist({ items, onSave }: {
  items: TaskChecklistItem[];
  onSave?: (items: TaskChecklistItem[]) => Promise<void>;
}) {
  const uiCopy = useUiCopy();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggle = async (index: number) => {
    if (pending.current || !onSave) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(items.map((item, position) => position === index ? { ...item, done: !item.done } : item));
    } catch (cause) {
      setError(errorMessage(cause, uiCopy("Chưa lưu được checklist.")));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return <View>
    <Text style={styles.strong}>{uiCopy("Checklist {0}/{1}", items.filter(({ done }) => done).length, items.length)}</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {items.map((item, index) => <Pressable key={index} accessibilityRole="checkbox" accessibilityLabel={item.title}
      accessibilityState={{ checked: item.done, disabled: !onSave || busy }} disabled={!onSave || busy}
      onPress={() => void toggle(index)} style={local.row}>
      <Icon name={item.done ? "check-square" : "square"} color={item.done ? colors.primaryDark : colors.textSoft} size={18} />
      <Text style={[local.label, item.done && local.checked]}>{item.title}</Text>
    </Pressable>)}
  </View>;
}

const local = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: 48, gap: 9,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  label: { flex: 1, color: colors.text, paddingVertical: 7 },
  checked: { color: colors.textSoft, textDecorationLine: "line-through" },
});
