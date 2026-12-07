import React, { memo, useEffect, useReducer, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { describeTaskProgressBlocks, taskProgressBlocks } from "../../../shared/taskDependencyProgress.ts";
import type { Project, Task, User } from "../../services/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import {
  canChangeTaskStatus,
  canManageTask,
  effectiveTaskStatus,
} from "../../domain/projectPolicy.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { styles } from "../../styles/app.ts";
import Button from "../ui/Button.tsx";
import TaskStatusBadge from "./TaskStatusBadge.tsx";

type TaskCardProps = {
  task: Task;
  tasksById: ReadonlyMap<string, Task>;
  project: Project;
  currentUserId: string;
  focused: boolean;
  assigneeLabel?: string;
  onLayout: (taskId: string, y: number) => void;
  onChangeStatus: (task: Task, status: Task["status"]) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

const userIdOf = (person?: User | string) =>
  typeof person === "string" ? person : person?._id || person?.id || "";
const statusLabels = { todo: "Chưa làm", doing: "Đang làm", done: "Hoàn thành" };
const statuses = ["todo", "doing", "done"] as const;

function TaskCard({
  task,
  tasksById,
  project,
  currentUserId,
  focused,
  assigneeLabel,
  onLayout,
  onChangeStatus,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const status = effectiveTaskStatus(task);
  const isMine = userIdOf(task.assignee) === currentUserId;
  const [showDetails, setShowDetails] = useState(false);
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
      Alert.alert(next === "done" ? "Chưa thể hoàn thành" : "Chưa thể bắt đầu", describeTaskProgressBlocks(currentBlocks));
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
            <Text style={styles.myTaskBadgeText}>★ Của bạn</Text>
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
          {task.dueAt ? `Hạn ${formatViDateTime(task.dueAt)}` : "Chưa đặt hạn"}
        </Text>
        {!!task.dependencies?.length && (
          <View style={[styles.taskStatusBadge, waiting ? styles.taskStatusDoing : styles.taskDependencyBadge]}>
            <Text style={[styles.taskStatusText, waiting ? styles.taskStatusDoingText : styles.taskDependencyBadgeText]}>
              ↳ {waiting ? "Chờ ràng buộc" : "Ràng buộc"} · {task.dependencies.length}
            </Text>
          </View>
        )}
      </View>
      {!!assigneeLabel && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Chi tiết công việc ${task.title}`}
          accessibilityState={{ expanded }} onPress={() => setShowDetails((current) => !current)}
          style={styles.scopeChip}>
          <Text style={styles.scopeChipText}>{expanded ? "Thu gọn" : "Chi tiết"}</Text>
        </Pressable>
      )}
      {expanded && !!task.startsAt && (
        <Text style={styles.taskTimeText}>
          Bắt đầu {formatViDateTime(task.startsAt)}
        </Text>
      )}
      {expanded && !!task.dependencies?.length && (
        <View style={styles.dependencySummary}>
          {task.dependencies.map(({ predecessorId, type, lagMinutes }) => {
            const block = blockedLinks.get(predecessorId);
            const title = tasksById.get(predecessorId)?.title ?? "công việc liên kết";
            return (
              <View key={predecessorId} style={styles.taskDependencyRow}>
                <View style={[styles.taskStatusBadge, styles.taskDependencyBadge]}>
                  <Text style={[styles.taskStatusText, styles.taskDependencyBadgeText]}>{type}</Text>
                </View>
                <View style={styles.taskDependencyCopy}>
                  <Text style={styles.taskDependencyTitle}>
                    {dependencyCondition(type, title)}
                  </Text>
                  <Text style={styles.taskTimeText}>
                    {block?.message || (lagMinutes ? formatDependencyLag(lagMinutes) : "Điều kiện đã đạt")}
                  </Text>
                  {block && (
                    <Text style={[styles.taskStatusText, styles.taskStatusDoingText]}>
                      {block.target === "start" ? "Chưa thể bắt đầu" : "Chưa thể hoàn thành"}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
      {expanded && <View style={styles.wrap}>
        {canChangeTaskStatus(project, task, currentUserId) && statuses.map((next) => {
          const selected = task.status === next;
          const blocked = next === "done" ? blocks.length > 0 : next === "doing" && startBlocked;
          return (
            <Pressable
              key={next}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityHint={blocked ? "Chạm để xem lý do chưa thể cập nhật" : undefined}
              onPress={() => pressStatus(next)}
              disabled={selected}
              style={[styles.smallButton, selected && styles.disabled, blocked && styles.taskProgressBlockedButton]}
            >
              <Text style={[styles.buttonText, blocked && styles.taskProgressBlockedText]}>{statusLabels[next]}</Text>
            </Pressable>
          );
        })}
        {canManageTask(project, task) && (
          <>
            <Button label="Sửa" onPress={() => onEdit(task)} secondary />
            <Button label="Xóa" onPress={() => onDelete(task)} secondary />
          </>
        )}
      </View>}
    </View>
  );
}

export default memo(TaskCard);
