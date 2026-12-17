import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { dependencyChoices, dependencyCondition, formatDependencyLag, parseTaskDependencies, type TaskDependencyDraft } from "../../domain/taskDependencies.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { Task, TaskDependency } from "../../types/api.ts";
import { filterTasksByTitle } from "../../utils/taskGroups.ts";
import { useEffect } from "react";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import TextField from "../ui/TextField.tsx";
import TaskStatusBadge from "./TaskStatusBadge.tsx";
import { errorMessage } from "../../utils/errors.ts";

type Props = {
  tasks: ReadonlyMap<string, Task>;
  taskId?: string;
  value: TaskDependencyDraft[];
  disabled: boolean;
  canAdd: boolean;
  onChange: (value: TaskDependencyDraft[]) => void;
  onEditingChange: (editing: boolean) => void;
};

const relationshipTypes = Object.keys(dependencyChoices) as TaskDependency["type"][];

export default function TaskDependenciesEditor({ tasks, taskId, value, disabled, canAdd, onChange, onEditingChange }: Props) {
  const uiCopy = useUiCopy();
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<TaskDependencyDraft | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState("");
  const selected = new Set(value.map(({ predecessorId }) => predecessorId));
  const available = [...tasks.values()].filter((task) => task._id !== taskId && !selected.has(task._id));
  const results = filterTasksByTitle(available, search);
  const editing = !!draft && canAdd;
  useEffect(() => {
    onEditingChange(editing);
    return () => onEditingChange(false);
  }, [editing, onEditingChange]);

  const edit = (row: TaskDependencyDraft) => {
    setDraft(row);
    setPicking(false);
    setSearch("");
    setAdvanced(!!Number(row.lagMinutes));
    setError("");
  };
  const confirm = () => {
    if (!draft) return;
    try {
      parseTaskDependencies([draft]);
      onChange(selected.has(draft.predecessorId)
        ? value.map((row) => row.predecessorId === draft.predecessorId ? draft : row)
        : [...value, draft]);
      setDraft(null);
    } catch (cause) {
      setError(errorMessage(cause, uiCopy("Kiểm tra lại thời gian chờ.")));
    }
  };

  return (
    <View style={styles.dependencySection}>
      <Text style={styles.fieldLabel}>{uiCopy("Ràng buộc tiến độ")}</Text>
      {!value.length && !draft && !picking && <Text style={styles.muted}>{uiCopy("Chọn công việc cần bắt đầu hoặc hoàn thành trước một mốc của việc này.")}</Text>}
      {value.map((row) => {
        const title = tasks.get(row.predecessorId)?.title || uiCopy("công việc liên kết");
        const lag = Number(row.lagMinutes);
        return <View key={row.predecessorId} style={styles.dependencyEditorRow}>
          <View style={styles.projectTitleRow}>
            <Icon name="link-2" size={18} color={tones.plum.ink} />
            <Text style={styles.strong}>{row.type}</Text>
          </View>
          <Text style={styles.strong}>{dependencyCondition(row.type, title)}</Text>
          {!!lag && <Text style={styles.muted}>{formatDependencyLag(lag)}</Text>}
          <View style={styles.wrap}>
            {canAdd && <Button label={uiCopy("Đổi quan hệ")} icon="edit-2" secondary disabled={disabled} onPress={() => edit(row)} />}
            <Button label={uiCopy("Gỡ")} icon="x" secondary disabled={disabled} onPress={() => {
              if (draft?.predecessorId === row.predecessorId) setDraft(null);
              onChange(value.filter((item) => item.predecessorId !== row.predecessorId));
            }} />
          </View>
        </View>;
      })}
      {!canAdd && <Text style={styles.error}>{uiCopy("Hãy gỡ ràng buộc hoặc chọn người phụ trách khác.")}</Text>}
      {canAdd && !draft && !!available.length && <Button
        label={picking ? uiCopy("Đóng danh sách") : uiCopy("Thêm ràng buộc")} icon={picking ? "x" : "link-2"} secondary disabled={disabled}
        onPress={() => { setPicking(!picking); setSearch(""); }} />}
      {canAdd && !draft && picking && <View style={styles.dependencyEditorRow}>
        <Text style={styles.strong}>{uiCopy("Chọn công việc làm mốc")}</Text>
        <TextField value={search} onChangeText={setSearch} placeholder={uiCopy("Tìm công việc trong dự án")} editable={!disabled} />
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.assigneeOptions}>
          {results.map((task) => <Pressable key={task._id} accessibilityRole="button" disabled={disabled} style={styles.assigneeOption}
            onPress={() => edit({ predecessorId: task._id, type: "FS", lagMinutes: "" })}>
            <View style={styles.assigneeOptionCopy}>
              <Text style={styles.assigneeOptionName}>{task.title}</Text>
              <TaskStatusBadge status={task.status} />
            </View>
            <Icon name="chevron-right" size={17} />
          </Pressable>)}
          {!results.length && <Text style={styles.muted}>{uiCopy("Không tìm thấy công việc phù hợp.")}</Text>}
        </ScrollView>
      </View>}
      {canAdd && draft && <View style={styles.dependencyEditorRow}>
        <Text style={styles.strong}>{uiCopy("Chọn cách hai việc liên kết")}</Text>
        <Text style={styles.muted}>{uiCopy("Công việc làm mốc ·") + " "}{tasks.get(draft.predecessorId)?.title}</Text>
        <View accessibilityRole="radiogroup">
          {relationshipTypes.map((type) => {
            const active = draft.type === type;
            return <Pressable key={type} accessibilityRole="radio" accessibilityState={{ checked: active }} disabled={disabled}
              onPress={() => setDraft({ ...draft, type })}
              style={[styles.assigneeOption, active && { backgroundColor: colors.primarySoft }]}>
              <Icon name={active ? "check-circle" : "circle"} size={18} color={active ? colors.primaryDark : colors.textSoft} />
              <View style={styles.assigneeOptionCopy}>
                <Text style={styles.strong}>{uiCopy(dependencyChoices[type].label)}</Text>
                <Text style={styles.muted}>{uiCopy(dependencyChoices[type].example)}</Text>
              </View>
              <Text style={styles.muted}>{type}</Text>
            </Pressable>;
          })}
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: advanced, disabled }} disabled={disabled}
          style={({ pressed }) => [local.timing, pressed && styles.pressed]} onPress={() => setAdvanced(!advanced)}>
          <Icon name="clock" size={17} color={colors.textSoft} />
          <Text style={local.timingLabel}>{uiCopy("Điều chỉnh thời gian chờ")}</Text>
          {!!Number(draft.lagMinutes) && <Text style={styles.muted}>{formatDependencyLag(Number(draft.lagMinutes))}</Text>}
          <Icon name={advanced ? "chevron-up" : "chevron-down"} size={16} color={colors.textSoft} />
        </Pressable>
        {advanced && <>
          <Text style={styles.muted}>{uiCopy("Nhập phút. Ví dụ 30 để chờ thêm nửa giờ hoặc −15 để cho phép mốc đến sớm 15 phút.")}</Text>
          <TextInput accessibilityLabel={uiCopy("Độ lệch theo phút")} editable={!disabled} keyboardType="numeric" placeholder="0" placeholderTextColor={colors.textSoft}
            style={styles.input} value={draft.lagMinutes} onChangeText={(lagMinutes) => { setDraft({ ...draft, lagMinutes }); setError(""); }} />
        </>}
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <View style={local.actions}>
          <Button label={uiCopy("Hủy")} quiet disabled={disabled} onPress={() => setDraft(null)} />
          <Button label={uiCopy("Xác nhận ràng buộc")} disabled={disabled} onPress={confirm} />
        </View>
      </View>}
    </View>
  );
}

const local = StyleSheet.create({
  timing: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 48, paddingVertical: 8,
    borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  timingLabel: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: "500" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, paddingTop: 6 },
});
