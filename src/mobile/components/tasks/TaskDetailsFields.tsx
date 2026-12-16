import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { maxTaskChecklistItems, maxTaskChecklistTitle, taskPriorities, type TaskChecklistItem, type TaskPriority } from "../../../shared/taskDetails.ts";
import { useUiCopy } from "../../services/language.ts";
import { priorityLabels } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";
import { colors, radius } from "../../styles/theme.ts";
import { useDialog } from "../ui/DialogProvider.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";

export default function TaskDetailsFields({ priority, checklist, disabled, onPriority, onChecklist }: {
  priority: TaskPriority;
  checklist: TaskChecklistItem[];
  disabled: boolean;
  onPriority: (value: TaskPriority) => void;
  onChecklist: (rows: TaskChecklistItem[]) => void;
}) {
  const uiCopy = useUiCopy();
  const { show } = useDialog();

  return <View style={local.fields}>
    <Pressable accessibilityRole="button" disabled={disabled}
      accessibilityLabel={uiCopy("Mức ưu tiên") + `, ${uiCopy(priorityLabels[priority])}`}
      onPress={() => show(uiCopy("Mức ưu tiên"), undefined, taskPriorities.map((value) => ({
        text: uiCopy(priorityLabels[value]), selected: value === priority, onPress: () => onPriority(value),
      })), { presentation: "sheet" })} style={local.priority}>
      <Icon name="flag" size={17} />
      <Text style={styles.fieldLabel}>{uiCopy("Mức ưu tiên")}</Text>
      <Text style={[local.value, priority === "urgent" && styles.error]}>{uiCopy(priorityLabels[priority])}</Text>
      <Icon name="chevron-down" size={16} />
    </Pressable>
    <View style={local.checklist}>
      <View style={local.heading}>
        <Text style={[styles.fieldLabel, local.value]}>{uiCopy("Checklist")}</Text>
        <Pressable accessibilityRole="button" disabled={disabled || checklist.length >= maxTaskChecklistItems}
          onPress={() => onChecklist([...checklist, { title: "", done: false }])} style={local.add}>
          <Icon name="plus" size={17} color={colors.primaryDark} />
          <Text style={local.addText}>{uiCopy("Thêm mục checklist")}</Text>
        </Pressable>
      </View>
      {checklist.map((row, index) => <View key={index} style={local.item}>
        <IconButton icon={row.done ? "check-square" : "square"} disabled={disabled} label={uiCopy(row.done ? "Bỏ đánh dấu mục {0}" : "Đánh dấu mục {0}", index + 1)}
          onPress={() => onChecklist(checklist.map((item, position) => position === index ? { ...item, done: !item.done } : item))} />
        <TextInput style={local.input} value={row.title} editable={!disabled} maxLength={maxTaskChecklistTitle}
          accessibilityLabel={uiCopy("Mục checklist {0}", index + 1)} placeholder={uiCopy("Tên mục")}
          placeholderTextColor={colors.textSoft}
          onChangeText={(title) => onChecklist(checklist.map((item, position) => position === index ? { ...item, title } : item))} />
        <IconButton icon="x" disabled={disabled} label={uiCopy("Xóa mục {0}", index + 1)}
          onPress={() => onChecklist(checklist.filter((_, position) => position !== index))} />
      </View>)}
    </View>
  </View>;
}

const local = StyleSheet.create({
  fields: { gap: 10 },
  priority: { minHeight: 48, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8,
    borderRadius: radius.action, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  value: { flex: 1, color: colors.text, fontWeight: "600" },
  checklist: { paddingHorizontal: 2 },
  heading: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  add: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 4 },
  addText: { color: colors.primaryDark, fontWeight: "600" },
  item: { flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  input: { flex: 1, minWidth: 0, paddingVertical: 9, fontSize: 15, color: colors.text },
});
