import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { canCreateTask, effectiveTaskStatus, idOf } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import { colors, radius } from "../../styles/theme.ts";
import type { CalendarEvent, Project, Task, User } from "../../types/api.ts";
import type { ProjectTab } from "../../types/index.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { projectTaskInfo, type ProjectWorkFilter } from "../../utils/projectWork.ts";
import { compareTasksForDisplay } from "../../utils/taskGroups.ts";
import TaskStatusBadge from "../tasks/TaskStatusBadge.tsx";
import Button from "../ui/Button.tsx";
import { BentoCard, CardGrid, CompactTable, DetailSheet, MetricCard } from "../ui/Dashboard.tsx";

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
  const uiCopy = useUiCopy();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const [selectedId, setSelectedId] = useState<string>();
  const now = Date.now();
  const byId = new Map(tasks.map((task) => [task._id, task]));
  const info = tasks.map((task) => projectTaskInfo(task, byId, now));
  const done = info.filter((item) => item.done).length;
  const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  const metrics = [
    { title: uiCopy("Đến hạn trong 24 giờ"), value: info.filter((item) => item.dueSoon).length, filter: "dueSoon", icon: "clock", tone: "ochre" },
    { title: uiCopy("Quá hạn"), value: info.filter((item) => item.overdue).length, filter: "overdue", icon: "alert-circle", tone: "clay" },
    { title: uiCopy("Chờ ràng buộc"), value: info.filter((item) => item.blocked).length, filter: "blocked", icon: "link-2", tone: "plum" },
  ] as const;
  const nextDeadline = events.filter((event) => event.kind === "project_deadline" && Date.parse(event.startsAt) >= now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  const priority = info.filter(({ overdue, dueSoon, blocked }) => overdue || dueSoon || blocked)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || compareTasksForDisplay(a.task, b.task))
    .slice(0, 4);
  const selected = priority.find(({ task }) => task._id === selectedId)?.task;
  const memberName = (task: Task) => members.find((member) => member._id === idOf(task.assignee))?.name ?? uiCopy("Chưa phân công");
  const details = selected && <>
    <TaskStatusBadge status={effectiveTaskStatus(selected, now)} />
    <Text style={styles.muted}>{memberName(selected)} · {selected.dueAt ? formatViDateTime(selected.dueAt) : uiCopy("Chưa đặt hạn")}</Text>
    {!!selected.description && <Text style={styles.subtitle}>{selected.description}</Text>}
    {!!selected.dependencies?.length && <Text style={styles.muted}>{selected.dependencies.length} {uiCopy("ràng buộc tiến độ")}</Text>}
    <Button label={uiCopy("Mở công việc")} icon="arrow-up-right" onPress={() => { setSelectedId(undefined); onOpenTask(selected); }} />
  </>;

  return (
    <>
      {!!project.description?.trim() && <Text style={styles.subtitle}>{project.description}</Text>}
      <View style={w.actionRow}>
        {canCreateTask(project) && <Button icon="plus" label={uiCopy("Tạo công việc")} onPress={onCreateTask} />}
        <Button icon="columns" label={uiCopy("Mở bảng việc")} onPress={() => onOpenBoard()} secondary />
      </View>
      <CardGrid>
        <MetricCard label={uiCopy("{0}/{1} công việc hoàn thành", done, tasks.length)} value={`${percent}%`} icon="check-square" progress={percent} onPress={() => onSelectTab("progress")} />
        {metrics.map(({ title, value, filter, tone, icon }) => <MetricCard key={filter} label={title} value={value}
          icon={icon} tone={tone} onPress={() => onOpenBoard(filter)} />)}
      </CardGrid>
      <CardGrid columns={3}>
        <BentoCard icon="flag" title={uiCopy("Mốc tiếp theo")} tone="ochre" detail={nextDeadline ? `${nextDeadline.title} · ${formatViDateTime(nextDeadline.startsAt)}` : uiCopy("Mở lịch dự án")}
          onPress={() => nextDeadline ? onOpenDeadline(nextDeadline) : onSelectTab("calendar")} />
        <BentoCard icon="message-circle" title={uiCopy("Trao đổi nhóm")} onPress={() => onSelectTab("chat")} />
        <BentoCard icon="file-text" title={uiCopy("Thảo luận và tài liệu")} tone="plum" onPress={() => onSelectTab("discussion")} />
      </CardGrid>
      <View style={[s.columns, isLargeScreen && s.wide]}>
        <View style={[s.main, isLargeScreen && s.mainWide]}>
          <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Cần chú ý")}</Text>
          {priority.length ? <CompactTable columns={[{ label: uiCopy("Công việc"), width: 142 }, { label: uiCopy("Phụ trách"), width: 100 }, { label: uiCopy("Hạn"), width: 103, numeric: true }, { label: uiCopy("Trạng thái"), width: 103 }]}
            rows={priority.map(({ task, blocked }) => ({ id: task._id, label: `Xem ${task.title}`, selected: selectedId === task._id,
              onPress: () => setSelectedId(task._id), cells: [task.title, memberName(task), task.dueAt ? formatViDateTime(task.dueAt) : uiCopy("Chưa đặt hạn"),
                blocked ? uiCopy("Chờ ràng buộc") : <TaskStatusBadge status={effectiveTaskStatus(task, now)} />] }))} /> :
            <View style={styles.emptyCard}><Text style={styles.muted}>{tasks.length ? uiCopy("Chưa có việc sắp đến hạn, quá hạn hoặc chờ ràng buộc.") : uiCopy("Chưa có công việc trong dự án.")}</Text></View>}
        </View>
        {isLargeScreen && !!priority.length && <View style={s.detail}>
          <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? uiCopy("Chi tiết công việc")}</Text>
          {details || <Text style={styles.muted}>{uiCopy("Chọn một dòng trong bảng.")}</Text>}
        </View>}
      </View>
      {!isLargeScreen && selected && <DetailSheet title={selected.title} onClose={() => setSelectedId(undefined)}>{details}</DetailSheet>}
    </>
  );
}

const s = StyleSheet.create({
  columns: { gap: 16, alignItems: "stretch" },
  wide: { flexDirection: "row", alignItems: "flex-start" },
  main: { minWidth: 0, gap: 9 },
  mainWide: { flex: 1 },
  detail: { flex: 0.65, minWidth: 0, gap: 8, padding: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
});
