import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { effectiveTaskStatus, idOf, taskStatusLabels } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";
import { colors, radius, spacing, tones } from "../../styles/theme.ts";
import type { CalendarEvent, Project, Task, User } from "../../types/api.ts";
import type { ProjectTab } from "../../types/index.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { projectTaskInfo, type ProjectWorkFilter } from "../../utils/projectWork.ts";
import { compareTasksForDisplay } from "../../utils/taskGroups.ts";
import TaskStatusBadge from "../tasks/TaskStatusBadge.tsx";
import Button from "../ui/Button.tsx";
import { BentoCard, CardGrid, CompactTable, DetailSheet, MetricCard, ProgressTrack } from "../ui/Dashboard.tsx";
import Icon from "../ui/Icon.tsx";

type Props = {
  project: Project;
  tasks: Task[];
  events: CalendarEvent[];
  members: User[];
  onOpenDeadline: (event: CalendarEvent) => void;
  onOpenBoard: (filter?: ProjectWorkFilter) => void;
  onOpenTask: (task: Task) => void;
  onSelectTab: (tab: ProjectTab) => void;
};

export default function ProjectOverview({ project, tasks, events, members, onOpenDeadline, onOpenBoard, onOpenTask, onSelectTab }: Props) {
  const uiCopy = useUiCopy();
  const { width, fontScale } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const [selectedId, setSelectedId] = useState<string>();
  const [priorityExpanded, setPriorityExpanded] = useState(true);
  const now = Date.now();
  const byId = new Map(tasks.map((task) => [task._id, task]));
  const info = tasks.map((task) => projectTaskInfo(task, byId, now));
  const done = info.filter((item) => item.done).length;
  const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  const progressLabel = uiCopy("{0}/{1} công việc hoàn thành", done, tasks.length);
  const blockedLabel = uiCopy("Chờ ràng buộc");
  const metrics = [
    { title: uiCopy("Đến hạn trong 24 giờ"), value: info.filter((item) => item.dueSoon).length, filter: "dueSoon", icon: "clock", tone: "ochre" },
    { title: uiCopy("Quá hạn"), value: info.filter((item) => item.overdue).length, filter: "overdue", icon: "alert-circle", tone: "clay" },
    { title: blockedLabel, value: info.filter((item) => item.blocked).length, filter: "blocked", icon: "link-2", tone: "plum" },
  ] as const;
  const attentionMetrics = metrics.filter(({ value }) => value > 0);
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

  const shortcuts = <CardGrid columns={3}>
    <BentoCard icon="flag" title={uiCopy("Mốc tiếp theo")} tone="ochre" detail={nextDeadline ? `${nextDeadline.title} · ${formatViDateTime(nextDeadline.startsAt)}` : uiCopy("Mở lịch dự án")}
      onPress={() => nextDeadline ? onOpenDeadline(nextDeadline) : onSelectTab("calendar")} />
    <BentoCard icon="message-circle" title={uiCopy("Trao đổi nhóm")} onPress={() => onSelectTab("chat")} />
    <BentoCard icon="file-text" title={uiCopy("Thảo luận và tài liệu")} tone="plum" onPress={() => onSelectTab("discussion")} />
  </CardGrid>;

  return (
    <>
      {!!project.description?.trim() && <Text style={styles.subtitle}>{project.description}</Text>}
      {isLargeScreen ? <>
        <CardGrid>
          <MetricCard label={progressLabel} value={`${percent}%`} icon="check-square" progress={percent} onPress={() => onSelectTab("progress")} />
          {metrics.map(({ title, value, filter, tone, icon }) => <MetricCard key={filter} label={title} value={value}
            icon={icon} tone={tone} onPress={() => onOpenBoard(filter)} />)}
        </CardGrid>
        {shortcuts}
      </> : <View style={s.summary}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${progressLabel}, ${percent}%`}
          style={({ pressed }) => [s.summaryButton, s.progressPanel, pressed && s.pressed]} onPress={() => onSelectTab("progress")}>
          <View style={s.progressHeading}>
            <Text style={s.progressValue}>{percent}%</Text>
            <Text style={[s.metricLabel, s.progressLabel]}>{progressLabel}</Text>
            <Icon name="chevron-right" size={20} color={colors.primaryDark} />
          </View>
          <ProgressTrack value={percent} label={progressLabel} />
        </Pressable>
        {!!attentionMetrics.length && <View style={s.metricList}>
          {attentionMetrics.map(({ title, value, filter, icon, tone }) => (
            <Pressable key={filter} accessibilityRole="button" accessibilityLabel={`${title}, ${value}`}
              style={({ pressed }) => [s.summaryButton, s.metricButton, fontScale > 1.2 && s.metricButtonLargeText,
                { backgroundColor: tones[tone].paper }, pressed && s.pressed]}
              onPress={() => onOpenBoard(filter)}>
              <View style={s.metricCount}>
                <Icon name={icon} size={15} color={tones[tone].ink} />
                <Text style={[s.metricValue, { color: tones[tone].ink }]}>{value}</Text>
              </View>
              <Text style={s.metricLabel}>{title}</Text>
            </Pressable>
          ))}
        </View>}
      </View>}
      <View style={s.priorityPanel}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: priorityExpanded }}
          onPress={() => setPriorityExpanded((expanded) => !expanded)}
          style={({ pressed }) => [s.priorityHeader, pressed && s.pressed]}>
          <Text style={[styles.heading, s.priorityTitle]}>{uiCopy("Cần chú ý")}</Text>
          <Icon name={priorityExpanded ? "chevron-up" : "chevron-down"} size={18} color={colors.primaryDark} />
        </Pressable>
        {priorityExpanded && (
          <View style={[s.columns, isLargeScreen && s.wide]}>
            <View style={[s.main, isLargeScreen && s.mainWide]}>
              {!priority.length ? (
                <View style={styles.emptyCard}><Text style={styles.muted}>{tasks.length ? uiCopy("Chưa có việc sắp đến hạn, quá hạn hoặc chờ ràng buộc.") : uiCopy("Chưa có công việc trong dự án.")}</Text></View>
              ) : isLargeScreen ? (
                <CompactTable columns={[{ label: uiCopy("Công việc"), width: 142 }, { label: uiCopy("Phụ trách"), width: 100 }, { label: uiCopy("Hạn"), width: 103, numeric: true }, { label: uiCopy("Trạng thái"), width: 103 }]}
                  rows={priority.map(({ task, blocked }) => ({ id: task._id, label: uiCopy("Xem {0}", task.title), selected: selectedId === task._id,
                    onPress: () => setSelectedId(task._id), cells: [task.title, memberName(task), task.dueAt ? formatViDateTime(task.dueAt) : uiCopy("Chưa đặt hạn"),
                      blocked ? blockedLabel : <TaskStatusBadge status={effectiveTaskStatus(task, now)} />] }))} />
              ) : (
                <View style={s.priorityList}>
                  {priority.map(({ task, blocked, overdue }) => {
                    const assignee = memberName(task);
                    const deadline = task.dueAt ? uiCopy("Hạn · {0}", formatViDateTime(task.dueAt)) : uiCopy("Chưa đặt hạn");
                    const status = effectiveTaskStatus(task, now);
                    const showStatus = !blocked || overdue;
                    const label = [uiCopy("Xem {0}", task.title), `${uiCopy("Phụ trách")} ${assignee}`, deadline];
                    if (showStatus) label.push(uiCopy(taskStatusLabels[status]));
                    if (blocked) label.push(blockedLabel);
                    return (
                      <Pressable key={task._id} accessibilityRole="button" accessibilityLabel={label.join(". ")}
                        style={({ pressed }) => [s.priorityRow, pressed && s.pressed]} onPress={() => setSelectedId(task._id)}>
                        <View style={s.priorityCopy}>
                          <Text style={styles.strong}>{task.title}</Text>
                          <View style={s.priorityMeta}>
                            <View style={s.metaItem}>
                              <Icon name="user" size={15} />
                              <Text style={[s.metaText, s.metricLabel]}>{assignee}</Text>
                            </View>
                            <View style={s.metaItem}>
                              <Icon name="calendar" size={15} />
                              <Text style={[s.metaText, s.metricLabel]}>{deadline}</Text>
                            </View>
                          </View>
                          <View style={s.priorityMeta}>
                            {showStatus && <TaskStatusBadge status={status} />}
                            {blocked && <Text style={[styles.taskStatusBadge, styles.taskStatusText, s.blockedBadge]}>{blockedLabel}</Text>}
                          </View>
                        </View>
                        <Icon name="chevron-right" size={18} />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
            {isLargeScreen && !!priority.length && <View style={s.detail}>
              <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? uiCopy("Chi tiết công việc")}</Text>
              {details || <Text style={styles.muted}>{uiCopy("Chọn một dòng trong bảng.")}</Text>}
            </View>}
          </View>
        )}
      </View>
      {!isLargeScreen && shortcuts}
      {!isLargeScreen && selected && <DetailSheet title={selected.title} onClose={() => setSelectedId(undefined)}>{details}</DetailSheet>}
    </>
  );
}

const s = StyleSheet.create({
  summary: { gap: 8 },
  summaryButton: { minHeight: spacing.control, gap: 4, justifyContent: "center", paddingVertical: 8, paddingHorizontal: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control },
  progressPanel: { padding: 16, paddingVertical: 14, gap: 10, borderWidth: 0, borderRadius: radius.card, backgroundColor: colors.primarySoft },
  progressHeading: { flexDirection: "row", alignItems: "center", gap: 12 },
  progressValue: { color: colors.primaryDark, fontSize: 30, lineHeight: 38, fontWeight: "700", fontVariant: ["tabular-nums"], flexShrink: 1 },
  progressLabel: { flex: 1 },
  metricList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metricButton: { flexBasis: 96, flexGrow: 1, justifyContent: "flex-start", borderColor: "transparent", paddingHorizontal: 12 },
  metricButtonLargeText: { flexBasis: 132 },
  metricCount: { flexDirection: "row", alignItems: "center", gap: 6 },
  metricValue: { color: colors.text, fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"], flexShrink: 1 },
  metricLabel: { color: colors.textSoft, fontSize: 13 },
  priorityPanel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
  priorityHeader: { minHeight: spacing.control, flexDirection: "row", alignItems: "center", gap: 8, padding: spacing.row, borderRadius: radius.card },
  priorityTitle: { flex: 1 },
  columns: { gap: 16, alignItems: "stretch", paddingHorizontal: 8, paddingBottom: 8 },
  wide: { flexDirection: "row", alignItems: "flex-start" },
  main: { minWidth: 0, gap: 9 },
  mainWide: { flex: 1 },
  priorityList: { gap: 8 },
  priorityRow: { flexDirection: "row", alignItems: "center", gap: spacing.row, minHeight: spacing.control, padding: spacing.row, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
  priorityCopy: { flex: 1, minWidth: 0, gap: 6 },
  priorityMeta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, maxWidth: "100%" },
  metaText: { flexShrink: 1 },
  blockedBadge: { color: tones.plum.ink, backgroundColor: tones.plum.paper },
  pressed: { backgroundColor: colors.primarySoft },
  detail: { flex: 0.65, minWidth: 0, gap: 8, padding: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
});
