import { useUiCopy } from "../../services/language.ts";
import { memo, useEffect, useReducer, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { nextTaskStatuses, taskProgressBlocks } from "../../../shared/taskDependencyProgress.ts";
import type { TaskChecklistItem } from "../../../shared/taskDetails.ts";
import type { Project, Task, User } from "../../services/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import {
  canChangeTaskStatus,
  canManageTask,
  effectiveTaskStatus,
  priorityLabels,
  taskStatusLabels,
} from "../../domain/projectPolicy.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { formatHours } from "../../domain/workload.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import { Avatar } from "../ui/Header.tsx";
import TaskStatusBadge from "./TaskStatusBadge.tsx";
import TaskStatusGlyph from "./TaskStatusGlyph.tsx";
import TaskCrossProjectLinks from "./TaskCrossProjectLinks.tsx";
import TaskChecklist from "./TaskChecklist.tsx";
import TaskWorkLog from "./TaskWorkLog.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

type TaskCardProps = {
  task: Task;
  tasksById: ReadonlyMap<string, Task>;
  project: Project;
  currentUserId: string;
  focused: boolean;
  assigneeLabel?: string;
  showAssigneeAvatar?: boolean;
  onLayout: (taskId: string, y: number) => void;
  onChangeStatus: (task: Task, status: Task["status"], note?: string) => void;
  onSaveChecklist: (task: Task, items: TaskChecklistItem[]) => Promise<void>;
  onOpenRelatedTask: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

const userIdOf = (person?: User | string) =>
  typeof person === "string" ? person : person?._id || person?.id || "";
const actionLabels = { ...taskStatusLabels, doing: "Bắt đầu làm", review: "Gửi duyệt", changes: "Yêu cầu sửa", done: "Hoàn thành" };

function TaskCard({
  task,
  tasksById,
  project,
  currentUserId,
  focused,
  assigneeLabel,
  showAssigneeAvatar,
  onLayout,
  onChangeStatus,
  onSaveChecklist,
  onOpenRelatedTask,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const status = effectiveTaskStatus(task);
  const isMine = userIdOf(task.assignee) === currentUserId;
  // Opens when the task is focused (e.g. opened from the calendar), but the user can still collapse it.
  const [showDetails, setShowDetails] = useState(focused);
  useEffect(() => { if (focused) setShowDetails(true); }, [focused]);
  const [noteFor, setNoteFor] = useState<"review" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const manager = canManageTask(project, task);
  const statuses = nextTaskStatuses(task.status, !!project.reviewRequired, manager && (project.myRole !== "MANAGER" || !isMine))
    .filter((next) => next !== "review" || isMine);
  const submittedLink = task.submission?.match(/https?:\/\/[^\s]+/i)?.[0];
  const expanded = showDetails;
  const [clockTick, refreshClock] = useReducer((tick: number) => tick + 1, 0);
  const blocksFor = (next: Task["status"]) =>
    taskProgressBlocks(task.status, next, task.dependencies, tasksById, Date.now());
  const blocks = blocksFor("done");
  const blockedLinks = new Map(blocks.map((block) => [block.predecessorId, block]));
  const startBlocked = blocks.some((block) => block.target === "start");
  const waiting = task.status === "todo" ? startBlocked : blocks.length > 0;
  const nextReadyAt = blocks.reduce((first, block) => Math.min(first, block.readyAt ?? Infinity), Infinity);

  useEffect(() => {
    if (!Number.isFinite(nextReadyAt)) return;
    const remaining = Math.max(0, nextReadyAt - Date.now());
    const timer = setTimeout(refreshClock, Math.min(remaining + 1, 2_147_483_647));
    return () => clearTimeout(timer);
  }, [clockTick, nextReadyAt]);

  const pressStatus = (next: Task["status"]) => {
    const currentBlocks = blocksFor(next);
    if (currentBlocks.length) {
      const first = tasksById.get(currentBlocks[0].predecessorId);
      showDialog(next === "done" ? uiCopy("Chưa thể hoàn thành") : uiCopy("Chưa thể bắt đầu"),
        currentBlocks.map((block) => block.message).join("\n\n"), [
          { text: uiCopy("Đóng"), style: "cancel" },
          ...(first ? [{ text: uiCopy("Mở việc làm mốc"), onPress: () => onOpenRelatedTask(first) }] : []),
        ], { tone: "warning", icon: "link" });
      return;
    }
    if (next === "review" || next === "changes") {
      setNoteFor(next);
      setNote("");
      return;
    }
    onChangeStatus(task, next);
  };

  const meta = [
    task.dueAt ? uiCopy("Hạn {0}", formatViDateTime(task.dueAt)) : uiCopy("Chưa đặt hạn"),
    showAssigneeAvatar ? undefined : assigneeLabel,
  ].filter(Boolean).join(" · ");
  const attention = [
    task.priority && task.priority !== "normal" ? uiCopy("Ưu tiên {0}", uiCopy(priorityLabels[task.priority])) : "",
    task.checklist?.length ? uiCopy("Checklist {0}/{1}", task.checklist.filter(({ done }) => done).length, task.checklist.length) : "",
    status === "overdue" ? uiCopy("Quá hạn") : "",
    task.status === "review" || task.status === "changes" ? uiCopy(taskStatusLabels[task.status]) : "",
    task.dependencies?.length ? `${waiting ? uiCopy("Chờ ràng buộc") : uiCopy("Ràng buộc")} · ${task.dependencies.length}` : "",
  ].filter(Boolean);
  return (
    <View
      onLayout={(event) => onLayout(task._id, event.nativeEvent.layout.y)}
      style={[local.container, focused && local.focused]}
    >
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={[task.title, uiCopy(taskStatusLabels[task.status]), meta, showAssigneeAvatar ? assigneeLabel : "", ...attention, isMine ? uiCopy("Của bạn") : ""].filter(Boolean).join(". ")}
        accessibilityHint={expanded ? uiCopy("Thu gọn") : uiCopy("Chi tiết")}
        onPress={() => setShowDetails(!expanded)} style={({ pressed }) => [local.row, pressed && local.pressed]}>
        <TaskStatusGlyph status={task.status} />
        <View style={local.copy}>
          <Text style={[local.title, task.status === "done" && local.doneTitle]}>{task.title}</Text>
          <Text style={local.meta}>{meta}</Text>
          {!!attention.length && (
            <View style={local.attentionRow}>
              {!!task.dependencies?.length && <Icon name="link" size={13} color={waiting ? colors.warning : colors.textSoft} />}
              <Text style={[local.meta, status === "overdue" ? local.danger : waiting ? local.warning : local.accent]}>{attention.join(" · ")}</Text>
            </View>
          )}
        </View>
        {showAssigneeAvatar && assigneeLabel ? <Avatar name={assigneeLabel} /> : (
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.textSoft} />
        )}
      </Pressable>
      {expanded && <View style={local.details}>
      {showAssigneeAvatar && <Text style={styles.taskTimeText}>{assigneeLabel || uiCopy("Chưa phân công")}</Text>}
      {!!task.description && (
        <Text style={styles.taskDescription}>{task.description}</Text>
      )}
      {!!task.checklist?.length && <TaskChecklist items={task.checklist} onSave={manager ||
        (!project.archived && isMine && task.status !== "review" && task.status !== "done")
        ? (items) => onSaveChecklist(task, items) : undefined} />}
      <View style={styles.taskMetaRow}><TaskStatusBadge status={status} /></View>
      {expanded && !!task.startsAt && (
        <Text style={styles.taskTimeText}>{uiCopy("Bắt đầu") + " "}{formatViDateTime(task.startsAt)}
        </Text>
      )}
      {expanded && task.estimatedMinutes != null && <Text style={styles.taskTimeText}>{uiCopy("Ước tính") + " "}{formatHours(task.estimatedMinutes)}</Text>}
      <TaskWorkLog key={task._id} projectId={project._id} taskId={task._id} userId={currentUserId}
        estimate={task.estimatedMinutes} canAdd={!project.archived && (manager || isMine)} readOnly={project.archived} />
      {expanded && !!task.dependencies?.length && (
        <View style={styles.dependencySummary}>
          {task.dependencies.map(({ predecessorId, type, lagMinutes }) => {
            const block = blockedLinks.get(predecessorId);
            const predecessor = tasksById.get(predecessorId);
            const title = predecessor?.title ?? uiCopy("công việc liên kết");
            return (
              <Pressable key={predecessorId} style={styles.taskDependencyRow} disabled={!predecessor}
                accessibilityRole={predecessor ? "button" : undefined}
                accessibilityHint={predecessor ? uiCopy("Mở công việc làm mốc") : undefined}
                onPress={() => { if (predecessor) onOpenRelatedTask(predecessor); }}>
                <View style={[styles.taskStatusBadge, styles.taskDependencyBadge]}>
                  <Text style={[styles.taskStatusText, styles.taskDependencyBadgeText]}>{type}</Text>
                </View>
                <View style={styles.taskDependencyCopy}>
                  <Text style={styles.taskDependencyTitle}>
                    {dependencyCondition(type, title)}
                  </Text>
                  <Text style={styles.taskTimeText}>
                    {block?.message || (lagMinutes ? formatDependencyLag(lagMinutes) : uiCopy("Điều kiện đã đạt"))}
                  </Text>
                  {block && (
                    <Text style={[styles.taskStatusText, styles.taskStatusDoingText]}>
                      {block.target === "start" ? uiCopy("Chưa thể bắt đầu") : uiCopy("Chưa thể hoàn thành")}
                    </Text>
                  )}
                </View>
                {predecessor && <Icon name="chevron-right" size={17} />}
              </Pressable>
            );
          })}
        </View>
      )}
      {expanded && project.parentProject && project.allowCrossProjectLinks &&
        <TaskCrossProjectLinks key={task._id} projectId={project._id} taskId={task._id} />}
      {expanded && !!task.submission && <>
        <Text style={styles.strong}>{uiCopy("Kết quả bàn giao")}</Text>
        <Text selectable style={styles.taskDescription}>{task.submission}</Text>
        {!!submittedLink && <Button label={uiCopy("Mở liên kết bàn giao")} secondary
          onPress={() => void Linking.openURL(submittedLink).catch(() => showDialog(uiCopy("Chưa mở được liên kết")))} />}
      </>}
      {expanded && !!task.reviewNote && <>
        <Text style={styles.strong}>{uiCopy("Nội dung cần sửa")}</Text>
        <Text selectable style={styles.taskDescription}>{task.reviewNote}</Text>
      </>}
      {expanded && noteFor && statuses.includes(noteFor) && <>
        <Text style={styles.strong}>{noteFor === "review" ? uiCopy("Kết quả hoặc liên kết bàn giao") : uiCopy("Nội dung cần sửa")}</Text>
        <TextInput style={styles.input} multiline maxLength={2000} value={note} onChangeText={setNote}
          accessibilityLabel={noteFor === "review" ? uiCopy("Kết quả bàn giao") : uiCopy("Nội dung cần sửa")}
          placeholderTextColor={colors.textSoft} />
        <View style={styles.wrap}>
          <Button label={uiCopy("Hủy")} secondary onPress={() => setNoteFor(null)} />
          <Button label={uiCopy(actionLabels[noteFor])} disabled={!note.trim()} onPress={() => {
            onChangeStatus(task, noteFor, note.trim());
            setNoteFor(null);
          }} />
        </View>
      </>}
      {expanded && (!noteFor || !statuses.includes(noteFor)) && <View style={styles.wrap}>
        {canChangeTaskStatus(project, task, currentUserId) && statuses.map((next) => {
          const selected = task.status === next;
          const blocked = next === "done" ? blocks.length > 0 : next === "doing" && startBlocked;
          const primary = !blocked && ((task.status === "todo" || task.status === "changes") ? next === "doing"
            : task.status === "doing" ? next === (project.reviewRequired ? "review" : "done") : task.status === "review" && next === "done");
          return (
            <Pressable
              key={next}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityHint={blocked ? uiCopy("Chạm để xem lý do chưa thể cập nhật") : undefined}
              onPress={() => pressStatus(next)}
              disabled={selected}
              style={[styles.smallButton, styles.taskProgressAction, !primary && local.secondaryAction, selected && styles.disabled, blocked && styles.taskProgressBlockedButton]}
            >
              <Text style={[styles.buttonText, !primary && local.secondaryActionText, blocked && styles.taskProgressBlockedText]}>{next === "done" && task.status === "review" ? uiCopy("Duyệt hoàn thành") : uiCopy(actionLabels[next])}</Text>
            </Pressable>
          );
        })}
        {canManageTask(project, task) && (
          <>
            <Button label={uiCopy("Sửa")} onPress={() => onEdit(task)} secondary />
          </>
        )}
      </View>}
      {expanded && canManageTask(project, task) && (
        <Pressable accessibilityRole="button" onPress={() => onDelete(task)} style={local.deleteAction}>
          <Icon name="trash-2" size={16} color={colors.danger} />
          <Text style={local.deleteLabel}>{uiCopy("Xóa")}</Text>
        </Pressable>
      )}
      </View>}
    </View>
  );
}

const local = StyleSheet.create({
  container: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  focused: { borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: 8 },
  secondaryAction: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.borderStrong },
  secondaryActionText: { color: colors.text },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  pressed: { backgroundColor: colors.surfaceMuted },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  doneTitle: { color: colors.textSoft, textDecorationLine: "line-through" },
  meta: { color: colors.textSoft, fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] },
  attentionRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  danger: { color: colors.danger },
  warning: { color: colors.warning },
  accent: { color: colors.primaryDark },
  details: { gap: 10, paddingLeft: 36, paddingBottom: 14 },
  deleteAction: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  deleteLabel: { color: colors.danger, fontSize: 15, fontWeight: "600" },
});

export default memo(TaskCard);
