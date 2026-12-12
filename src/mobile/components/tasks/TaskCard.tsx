import { useUiCopy } from "../../services/language.ts";
import { memo, useEffect, useReducer, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";

import { nextTaskStatuses, taskProgressBlocks } from "../../../shared/taskDependencyProgress.ts";
import type { Project, Task, User } from "../../services/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import {
  canChangeTaskStatus,
  canManageTask,
  effectiveTaskStatus,
  taskStatusLabels,
} from "../../domain/projectPolicy.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { formatHours } from "../../domain/workload.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import TaskStatusBadge from "./TaskStatusBadge.tsx";
import TaskCrossProjectLinks from "./TaskCrossProjectLinks.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

type TaskCardProps = {
  task: Task;
  tasksById: ReadonlyMap<string, Task>;
  project: Project;
  currentUserId: string;
  focused: boolean;
  assigneeLabel?: string;
  onLayout: (taskId: string, y: number) => void;
  onChangeStatus: (task: Task, status: Task["status"], note?: string) => void;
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
  onLayout,
  onChangeStatus,
  onOpenRelatedTask,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const status = effectiveTaskStatus(task);
  const isMine = userIdOf(task.assignee) === currentUserId;
  const [showDetails, setShowDetails] = useState(false);
  const [noteFor, setNoteFor] = useState<"review" | "changes" | null>(null);
  const [note, setNote] = useState("");
  const manager = canManageTask(project, task);
  const statuses = nextTaskStatuses(task.status, !!project.reviewRequired, manager && (project.myRole !== "MANAGER" || !isMine))
    .filter((next) => next !== "review" || isMine);
  const submittedLink = task.submission?.match(/https?:\/\/[^\s]+/i)?.[0];
  const expanded = !assigneeLabel || showDetails;
  const [clockTick, refreshClock] = useReducer((tick: number) => tick + 1, 0);
  const blocksFor = (next: Task["status"]) =>
    taskProgressBlocks(task.status, next, task.dependencies, tasksById, Date.now());
  const blocks = blocksFor("done");
  const blockedLinks = new Map(blocks.map((block) => [block.predecessorId, block]));
  const startBlocked = blocks.some((block) => block.target === "start");
  const waiting = assigneeLabel && task.status === "todo" ? startBlocked : blocks.length > 0;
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

  return (
    <View
      onLayout={(event) => onLayout(task._id, event.nativeEvent.layout.y)}
      style={[
        styles.card,
        styles.groupedTaskCard,
        isMine && styles.myTaskCard,
        focused && styles.focusedTaskCard,
      ]}
    >
      <View style={styles.taskCardTitleRow}>
        <Text style={styles.taskCardTitle}>{task.title}</Text>
        {isMine && (
          <View style={styles.myTaskBadge}>
            <Text style={styles.myTaskBadgeText}>{uiCopy("★ Của bạn")}</Text>
          </View>
        )}
      </View>
      {!!assigneeLabel && <Text numberOfLines={1} style={styles.muted}>{assigneeLabel}</Text>}
      {expanded && !!task.description && (
        <Text style={styles.taskDescription}>{task.description}</Text>
      )}
      <View style={styles.taskMetaRow}>
        {(!assigneeLabel || status === "overdue") && <TaskStatusBadge status={status} />}
        <Text style={styles.taskTimeText}>
          {task.dueAt ? uiCopy("Hạn {0}", formatViDateTime(task.dueAt)) : uiCopy("Chưa đặt hạn")}
        </Text>
        {!!task.dependencies?.length && (
          <View style={[styles.taskStatusBadge, waiting ? styles.taskStatusDoing : styles.taskDependencyBadge]}>
            <Text style={[styles.taskStatusText, waiting ? styles.taskStatusDoingText : styles.taskDependencyBadgeText]}>
              ↳ {waiting ? uiCopy("Chờ ràng buộc") : uiCopy("Ràng buộc")} · {task.dependencies.length}
            </Text>
          </View>
        )}
      </View>
      {!!assigneeLabel && (
        <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Chi tiết công việc {0}", task.title)}
          accessibilityState={{ expanded }} onPress={() => setShowDetails((current) => !current)}
          style={styles.scopeChip}>
          <Text style={styles.scopeChipText}>{expanded ? uiCopy("Thu gọn") : uiCopy("Chi tiết")}</Text>
        </Pressable>
      )}
      {expanded && !!task.startsAt && (
        <Text style={styles.taskTimeText}>{uiCopy("Bắt đầu") + " "}{formatViDateTime(task.startsAt)}
        </Text>
      )}
      {expanded && task.estimatedMinutes != null && <Text style={styles.taskTimeText}>{uiCopy("Ước tính") + " "}{formatHours(task.estimatedMinutes)}</Text>}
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
          return (
            <Pressable
              key={next}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityHint={blocked ? uiCopy("Chạm để xem lý do chưa thể cập nhật") : undefined}
              onPress={() => pressStatus(next)}
              disabled={selected}
              style={[styles.smallButton, styles.taskProgressAction, selected && styles.disabled, blocked && styles.taskProgressBlockedButton]}
            >
              <Text style={[styles.buttonText, blocked && styles.taskProgressBlockedText]}>{next === "done" && task.status === "review" ? uiCopy("Duyệt hoàn thành") : uiCopy(actionLabels[next])}</Text>
            </Pressable>
          );
        })}
        {canManageTask(project, task) && (
          <>
            <Button label={uiCopy("Sửa")} onPress={() => onEdit(task)} secondary />
            <Button label={uiCopy("Xóa")} onPress={() => onDelete(task)} secondary />
          </>
        )}
      </View>}
    </View>
  );
}

export default memo(TaskCard);
