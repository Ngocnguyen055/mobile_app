import { useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import type { Progress, Task, User } from "../../services/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import {
  effectiveTaskStatus,
  taskStatusLabels,
} from "../../domain/projectPolicy.ts";
import { CardGrid, CompactTable, MetricCard } from "../ui/Dashboard.tsx";
import { styles } from "../../styles/app.ts";
import { orderTaskPeople } from "../../utils/taskGroups.ts";
import ProjectEffortPanel from "./ProjectEffortPanel.tsx";

type ProjectProgressTabProps = {
  projectId: string;
  onOpenById: (task: Pick<Task, "_id" | "project">) => void;
  progress: Progress | null;
  tasks: Task[];
  members: User[];
  currentUserId: string;
  expandedPeople: Record<string, boolean>;
  onTogglePerson: (userId: string) => void;
  onOpenProject: (projectId: string) => void;
  onOpenTask: (task: Task) => void;
};

const userIdOf = (person?: User | string) =>
  typeof person === "string" ? person : person?._id || person?.id || "";

function ProjectProgressTab({
  projectId, onOpenById,
  progress,
  tasks,
  members,
  currentUserId,
  expandedPeople,
  onTogglePerson,
  onOpenProject,
  onOpenTask,
}: ProjectProgressTabProps) {
  const uiCopy = useUiCopy();
  const people = orderTaskPeople(
    progress?.byPerson || [],
    members,
    currentUserId,
  );

  const total = progress?.total ?? 0;
  const done = progress?.done ?? 0;
  const percent = total ? Math.round(done / total * 100) : 0;

  return (
    <>
      <CardGrid columns={3}>
        <MetricCard label={uiCopy("{0}/{1} công việc hoàn thành", done, total)} value={`${percent}%`} progress={percent} icon="check-circle" />
        <MetricCard label={uiCopy("Đến hạn trong 24 giờ")} value={progress?.dueSoon ?? 0} icon="clock" tone="ochre" />
        <MetricCard label={uiCopy("Đã quá hạn")} value={progress?.overdue ?? 0} icon="alert-circle" tone="clay" />
      </CardGrid>
      <ProjectEffortPanel key={projectId} projectId={projectId} onOpen={onOpenById} />
      {!!progress?.byProject?.length && <CompactTable columns={[{ label: uiCopy("Dự án"), width: 142 }, { label: uiCopy("Hoàn thành"), width: 98, numeric: true }, { label: uiCopy("Quá hạn"), width: 77, numeric: true }]}
        rows={progress.byProject.map((item) => ({ id: item.projectId, label: uiCopy("Mở {0}", item.name), onPress: () => onOpenProject(item.projectId),
          cells: [item.name, `${item.done}/${item.total}`, item.overdue] }))} />}
      {!!people.length && <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Tiến độ theo thành viên")}</Text>}
      {people.map((person) => (
        <View style={styles.card} key={person.userId}>
          <View style={styles.progressPersonHeader}>
            <Text style={styles.progressPersonName}>
              {person.name ||
                members.find((member) => member._id === person.userId)?.name ||
                (person.userId ? person.userId : uiCopy("Chưa phân công"))}
            </Text>
            {person.userId === currentUserId && (
              <View style={styles.meBadge}>
                <Text style={styles.meBadgeText}>{uiCopy("BẠN")}</Text>
              </View>
            )}
            <Text style={styles.progressPersonCount}>
              {person.done}/{person.total}
            </Text>
          </View>
          <View style={styles.progressRow}>
            <View style={[styles.bar, styles.progressBar]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${person.total ? (100 * person.done) / person.total : 0}%`,
                  },
                ]}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: !!expandedPeople[person.userId] }}
              accessibilityLabel={uiCopy("Xem công việc của {0}", person.name || person.userId || uiCopy("chưa phân công"))}
              onPress={() => onTogglePerson(person.userId)}
              style={styles.expandButton}
            >
              <Text style={styles.strong}>
                {expandedPeople[person.userId] ? "▴" : "▾"}
              </Text>
            </Pressable>
          </View>
          {expandedPeople[person.userId] &&
            [
              ...(person.tasks ||
                tasks.filter(
                  (task) => userIdOf(task.assignee) === person.userId,
                )),
            ]
              .sort((left, right) =>
                left.title.localeCompare(right.title, "vi", {
                  sensitivity: "base",
                }),
              )
              .map((task) => {
                const status = effectiveTaskStatus(task);
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={task._id}
                    style={styles.row}
                    onPress={() => onOpenTask(task)}
                  >
                    <View
                      style={[
                        styles.taskIndicator,
                        status === "doing" && styles.taskDoing,
                        status === "done" && styles.taskDone,
                        status === "overdue" && styles.taskOverdue,
                      ]}
                    >
                      <Text
                        style={[
                          styles.taskIndicatorText,
                          status === "done" && styles.taskDoneText,
                          status === "overdue" && styles.taskOverdueText,
                        ]}
                      >
                        {status === "done"
                          ? "✓"
                          : status === "overdue"
                            ? uiCopy("×")
                            : ""}
                      </Text>
                    </View>
                    <View style={styles.memberText}>
                      <Text style={styles.strong}>{task.title}</Text>
                      <Text style={styles.muted}>
                        {uiCopy(taskStatusLabels[status])}
                        {task.dueAt ? ` · ${formatViDateTime(task.dueAt)}` : ""}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
        </View>
      ))}
    </>
  );
}

export default memo(ProjectProgressTab);
