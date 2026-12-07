import { Pressable, Text, View } from "react-native";
import { canCreateTask, effectiveTaskStatus, idOf } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { CalendarEvent, Project, Task, User } from "../../types/api.ts";
import type { ProjectTab } from "../../types/index.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { projectTaskInfo, type ProjectWorkFilter } from "../../utils/projectWork.ts";
import { compareTasksForDisplay } from "../../utils/taskGroups.ts";
import TaskStatusBadge from "../tasks/TaskStatusBadge.tsx";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import ProjectCover, { ProjectStamp } from "./ProjectCover.tsx";

type Props = {
  project: Project;
  tasks: Task[];
  events: CalendarEvent[];
  members: User[];
  onOpenDeadline: (event: CalendarEvent) => void;
  onOpenBoard: (filter?: ProjectWorkFilter) => void;
  onCreateTask: () => void;
  onOpenTask: (task: Task) => void;
  onSelectTab: (tab: ProjectTab) => void;
};

export default function ProjectOverview({ project, tasks, events, members, onOpenDeadline, onOpenBoard, onCreateTask, onOpenTask, onSelectTab }: Props) {
  const now = Date.now();
  const byId = new Map(tasks.map((task) => [task._id, task]));
  const info = tasks.map((task) => projectTaskInfo(task, byId, now));
  const done = info.filter((item) => item.done).length;
  const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  const metrics = [
    { title: "Tổng công việc", value: tasks.length, filter: "all", icon: "check-square", tone: "leaf" },
    { title: "Đến hạn trong 24 giờ", value: info.filter((item) => item.dueSoon).length, filter: "dueSoon", icon: "clock", tone: "ochre" },
    { title: "Quá hạn", value: info.filter((item) => item.overdue).length, filter: "overdue", icon: "alert-circle", tone: "clay" },
    { title: "Chờ ràng buộc", value: info.filter((item) => item.blocked).length, filter: "blocked", icon: "link-2", tone: "plum" },
  ] as const;
  const nextDeadline = events.filter((event) => event.kind === "project_deadline" && Date.parse(event.startsAt) >= now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const priority = info.filter(({ overdue, dueSoon, blocked }) => overdue || dueSoon || blocked)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || compareTasksForDisplay(a.task, b.task))
    .slice(0, 4);

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xem tiến độ, ${percent} phần trăm hoàn thành`}
        onPress={() => onSelectTab("progress")} style={({ pressed }) => pressed && styles.pressed}>
        <ProjectCover kind={project.kind || "independent"} style={w.overviewHero}>
          <View style={w.heroContent}>
            <View style={w.heroLabelRow}>
              <Text style={w.heroLabel}>Tiến độ dự án</Text>
              <Icon name="arrow-up-right" color={colors.onWorkspace} size={16} />
            </View>
            <Text style={w.heroValue}>{percent}%</Text>
            <View style={w.heroTrack}><View style={[w.heroFill, { width: `${percent}%` }]} /></View>
            <Text style={w.heroDescription}>{done}/{tasks.length} công việc hoàn thành</Text>
          </View>
        </ProjectCover>
      </Pressable>
      {!!project.description?.trim() && <Text style={styles.subtitle}>{project.description}</Text>}
      <View style={w.actionRow}>
        {canCreateTask(project) && <Button icon="plus" label="Tạo công việc" onPress={onCreateTask} />}
        <Button icon="columns" label="Mở bảng việc" onPress={() => onOpenBoard()} secondary />
      </View>
      {nextDeadline && (
        <Pressable accessibilityRole="button" onPress={() => onOpenDeadline(nextDeadline)}
          style={({ pressed }) => [w.deadlineCard, pressed && styles.pressed]}>
          <ProjectStamp icon="flag" tone="ochre" />
          <View style={styles.contactText}>
            <Text style={styles.muted}>Mốc tiếp theo</Text>
            <Text style={styles.strong}>{nextDeadline.title}</Text>
            <Text style={styles.subtitle}>{formatViDateTime(nextDeadline.startsAt)}</Text>
          </View>
          <Icon name="chevron-right" size={17} />
        </Pressable>
      )}
      <View style={w.metricGrid}>
        {metrics.map(({ title, value, filter, tone, icon }) => (
          <Pressable key={filter} accessibilityRole="button" accessibilityLabel={`${title}, ${value} công việc`}
            onPress={() => onOpenBoard(filter)} style={({ pressed }) => [w.metric, { backgroundColor: tones[tone].paper }, pressed && styles.pressed]}>
            <View style={w.metricTop}>
              <Icon name={icon} size={17} color={tones[tone].ink} />
              <Text style={[w.metricNumber, { color: tones[tone].ink }]}>{value}</Text>
            </View>
            <Text style={w.metricLabel}>{title}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.heading}>Cần chú ý</Text>
      {priority.length ? (
        <View style={w.priorityList}>
          {priority.map(({ task, blocked }, index) => {
            const name = members.find((member) => member._id === idOf(task.assignee))?.name;
            return (
              <Pressable key={task._id} accessibilityRole="button" onPress={() => onOpenTask(task)}
                style={[w.priorityRow, index > 0 && w.prioritySeparator]}>
                <View style={styles.contactText}>
                  <Text style={w.priorityTitle}>{task.title}</Text>
                  <Text style={styles.muted}>
                    {[name, task.dueAt && formatViDateTime(task.dueAt), blocked && "Chờ ràng buộc"].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <TaskStatusBadge status={effectiveTaskStatus(task, now)} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.muted}>{tasks.length ? "Chưa có việc sắp đến hạn, quá hạn hoặc chờ ràng buộc." : "Chưa có công việc trong dự án."}</Text>
        </View>
      )}
      <View style={w.actionRow}>
        <Button icon="message-circle" label="Trao đổi nhóm" onPress={() => onSelectTab("chat")} secondary />
        <Button icon="file-text" label="Thảo luận và tài liệu" onPress={() => onSelectTab("discussion")} secondary />
      </View>
    </>
  );
}
