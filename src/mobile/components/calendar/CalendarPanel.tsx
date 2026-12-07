import { useMemo, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  calendarCreatePermissions,
  calendarProjectId,
  matchesCalendarScope,
  type CalendarScope,
} from "../../domain/calendarPolicy.ts";
import {
  canManageTask,
  effectiveTaskStatus,
  taskStatusLabels,
} from "../../domain/projectPolicy.ts";
import { useCalendarEventEditor } from "../../hooks/useCalendarEventEditor.ts";
import type { ReminderOffset } from "../../services/local.ts";
import { styles } from "../../styles/calendar.ts";
import { colors } from "../../styles/theme.ts";
import type {
  CalendarEvent,
  Project,
  ProjectSummary,
  Task,
} from "../../types/api.ts";
import type { EventDraft } from "../../types/index.ts";
import {
  buildMonthGrid,
  buildWeekDays,
  dateKey,
  formatViCalendarTitle,
  formatViDate,
  formatViDateTime,
  formatViTime,
  moveCalendarDate,
  sameDay,
  type CalendarMode,
} from "../../utils/calendar.ts";
import {
  calendarAgenda,
  calendarTaskEntries,
  calendarTaskOverlaps,
  occursBetween,
  taskOccursBetween,
} from "../../utils/calendarAgenda.ts";
import { REMINDER_OPTIONS } from "../ui/ReminderSelect.tsx";
import Button from "../ui/Button.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import SegmentedControl from "../ui/SegmentedControl.tsx";
import CalendarGrid from "./CalendarGrid.tsx";
import EventEditorModal from "./EventEditorModal.tsx";
import { calendarModeOptions } from "../../services/appPreferences.ts";

type Props = {
  tasks: Task[];
  events: CalendarEvent[];
  projects: Project[];
  scope?: CalendarScope;
  project?: Project;
  readOnly?: boolean;
  canManageEvents?: boolean;
  initialEvent?: CalendarEvent | null;
  initialMode?: CalendarMode;
  defaultReminderOffsets: ReminderOffset[];
  onSaveEvent: (
    event: CalendarEvent | null,
    draft: EventDraft,
  ) => Promise<void>;
  onDeleteEvent: (event: CalendarEvent) => Promise<void>;
  onOpenTask: (task: Task) => void;
  onCreateTask?: (day: Date) => void;
  onOpenProjectEvent?: (event: CalendarEvent) => void;
  onInitialEventHandled?: () => void;
  onDeleteTask?: (task: Task) => void;
  onError: (message: string) => void;
};

const projectNameOf = (
  value: string | ProjectSummary | null | undefined,
  projects: Project[],
) => {
  if (!value) return "Cá nhân";
  if (typeof value !== "string") return value.name;
  return projects.find((project) => project._id === value)?.name || "Dự án";
};
function actionButton(
  label: string,
  action: () => void,
  secondary = false,
  disabled = false,
) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      disabled={disabled}
      style={[
        styles.button,
        secondary && styles.secondaryButton,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[styles.buttonText, secondary && styles.secondaryButtonText]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export default function CalendarPanel({
  tasks,
  events,
  projects,
  scope = "all",
  project,
  readOnly = false,
  canManageEvents = true,
  initialEvent,
  initialMode = "month",
  defaultReminderOffsets,
  onSaveEvent,
  onDeleteEvent,
  onOpenTask,
  onCreateTask,
  onOpenProjectEvent,
  onInitialEventHandled,
  onDeleteTask,
  onError,
}: Props) {
  const fixedProjectId = project?._id;
  const [mode, setMode] = useState<CalendarMode>(initialMode);
  const [selectedDay, setSelectedDay] = useState(new Date());

  const taskEntries = useMemo(
    () =>
      calendarTaskEntries(tasks.filter((task) => {
        if (fixedProjectId)
          return calendarProjectId(task.project) === fixedProjectId;
        return matchesCalendarScope(scope, task.project);
      })),
    [tasks, fixedProjectId, scope],
  );
  const visibleEvents = useMemo(
    () =>
      events.filter((event) => {
        if (fixedProjectId)
          return calendarProjectId(event.project) === fixedProjectId;
        return matchesCalendarScope(scope, event.project);
      }),
    [events, fixedProjectId, scope],
  );

  const selectedDayKey = dateKey(selectedDay);
  const selectedYear = selectedDayKey.slice(0, 4);
  const agenda = mode === "year" ? [] : calendarAgenda(taskEntries, visibleEvents, selectedDay);
  const selectedTasks = agenda.flatMap((item) => item.type === "task" ? [item.task] : []);
  const periodDays = mode === "month" ? buildMonthGrid(selectedDay).filter((day) => day !== null)
    : mode === "week" ? buildWeekDays(selectedDay) : [];
  const periodStart = periodDays[0] ? dateKey(periodDays[0]) : selectedYear + "-01-01";
  const periodEnd = periodDays.length ? dateKey(periodDays[periodDays.length - 1]) : selectedYear + "-12-31";
  const showPeriodSummary = mode !== "day";
  const periodTasks = showPeriodSummary ? taskEntries.filter((entry) => taskOccursBetween(entry, periodStart, periodEnd)).length : 0;
  const periodEvents = showPeriodSummary ? visibleEvents.filter((event) => occursBetween(event, periodStart, periodEnd)).length : 0;
  // The personal feed contains tasks assigned to the signed-in user across projects.
  const showTaskOverlaps = !fixedProjectId && scope !== "personal";
  const overlaps = showTaskOverlaps && mode !== "year"
    ? calendarTaskOverlaps(selectedTasks, selectedDay)
    : [];
  const overlappingTaskIds = new Set(overlaps.flatMap(({ first, second }) => [first._id, second._id]));
  const permissions = calendarCreatePermissions(scope, fixedProjectId);

  const editor = useCalendarEventEditor({
    selectedDay,
    onSelectedDayChange: setSelectedDay,
    fixedProjectId,
    readOnly,
    canManageEvents,
    canCreateEvent: permissions.canCreateEvent,
    initialEvent,
    defaultReminderOffsets,
    onInitialEventHandled,
    onSaveEvent,
  });
  const { beginNew, beginEdit } = editor;

  const confirmDeleteEvent = (event: CalendarEvent) =>
    Alert.alert(event.source === "google" ? "Xóa sự kiện trên Google Calendar?" : "Xóa sự kiện?", event.title, [
      { text: "Hủy", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: async () => {
          try { await onDeleteEvent(event); }
          catch (error) { onError(error instanceof Error ? error.message : String(error)); }
        },
      },
    ]);
  const canEditTask = (task: Task) => {
    const projectId = calendarProjectId(task.project);
    const taskProject = project ?? projects.find((row) => row._id === projectId);
    return !readOnly && !!taskProject && canManageTask(taskProject, task);
  };
  const showOverlapsFor = (task: Task) => {
    const details = overlaps.flatMap(({ first, second, start, end }) => {
      const other = first._id === task._id ? second : second._id === task._id ? first : null;
      if (!other) return [];
      const interval = `${formatViTime(start)}–${formatViTime(end)}`;
      return [`${interval} · ${other.title} (${projectNameOf(other.project, projects)})`];
    });
    Alert.alert(`Trùng giờ · ${task.title}`, [formatViDate(selectedDay), ...details].join("\n\n"));
  };

  return (
    <View style={styles.container}>
      <View style={styles.calendarCard}>
        <View style={styles.calendarHeader}>
          <View style={styles.calendarTitleWrap}>
            <Text accessibilityRole="header" style={styles.calendarTitle}>
              {formatViCalendarTitle(selectedDay, mode)}
            </Text>
            {!sameDay(selectedDay, new Date()) && (
              <Pressable accessibilityRole="button" onPress={() => setSelectedDay(new Date())} style={styles.todayButton}>
                <Text style={styles.todayLabel}>Về hôm nay</Text>
              </Pressable>
            )}
          </View>
          <IconButton icon="chevron-left" label="Kỳ lịch trước" onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, -1))} />
          <IconButton icon="chevron-right" label="Kỳ lịch sau" onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, 1))} />
        </View>
        <SegmentedControl label="Chế độ xem lịch" options={calendarModeOptions} value={mode} onChange={setMode} />
        <CalendarGrid
          mode={mode}
          selectedDay={selectedDay}
          taskEntries={taskEntries}
          visibleEvents={visibleEvents}
          showTaskOverlaps={showTaskOverlaps}
          setSelectedDay={setSelectedDay}
          setMode={setMode}
        />
        <View style={styles.legend}>
          <Text style={styles.legendTask}>● Công việc</Text>
          <Text style={styles.legendEvent}>◆ Sự kiện</Text>
          {visibleEvents.some((event) => event.kind === "project_deadline") && <Text style={styles.legendOverlap}>▲ Deadline</Text>}
          {showTaskOverlaps && mode !== "year" && <Text style={styles.legendOverlap}>! Trùng giờ</Text>}
        </View>
        {showPeriodSummary && mode !== "year" && (
          <Text style={styles.muted}>{periodTasks} công việc · {periodEvents} mục lịch trong {mode === "week" ? "tuần" : "tháng"}</Text>
        )}
      </View>

      <View style={styles.agendaHeader}>
        <View style={styles.calendarTitleWrap}>
          <Text accessibilityRole="header" style={styles.selectedTitle}>
            {mode === "year" ? `Tổng quan năm ${selectedYear}` : sameDay(selectedDay, new Date()) ? "Hôm nay" : formatViDate(selectedDay)}
          </Text>
          {mode !== "year" && sameDay(selectedDay, new Date()) && (
            <Text style={styles.muted}>{formatViDate(selectedDay)}</Text>
          )}
        </View>
        {!readOnly && canManageEvents && permissions.canCreateEvent && mode !== "year" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fixedProjectId ? "Thêm mục vào lịch dự án" : "Thêm sự kiện"}
            onPress={beginNew}
            style={({ pressed }) => [
              styles.addEventButton,
              pressed && styles.addEventButtonPressed,
            ]}
          >
            <Icon name="plus" color={colors.onWorkspace} size={17} />
            <Text style={styles.addEventText}>{fixedProjectId ? "Thêm mục" : "Sự kiện"}</Text>
          </Pressable>
        )}
      </View>

      {onCreateTask && mode !== "year" && (
        <View style={styles.wrap}>
          <Button icon="check-square" label="Lập công việc cho ngày này" secondary onPress={() => onCreateTask(selectedDay)} />
        </View>
      )}
      {mode === "year" && (
        <View style={styles.yearSummary}>
          <Text style={styles.yearSummaryValue}>
            {periodTasks} công việc · {periodEvents} mục lịch
          </Text>
          <Text style={styles.muted}>
            Chọn một tháng để mở lịch chi tiết của tháng đó.
          </Text>
        </View>
      )}
      {mode !== "year" && !agenda.length && (
        <EmptyState icon="calendar" title="Chưa có lịch trong ngày này" />
      )}
      {overlappingTaskIds.size > 0 && (
        <View style={styles.overlapSummary}>
          <Text style={styles.overlapText}>{overlappingTaskIds.size} công việc trùng giờ</Text>
        </View>
      )}
      {agenda.map((item) => {
        if (item.type === "task") {
          const { task, startsAt, dueAt } = item.task;
          return (
            <View style={styles.card} key={`task-${task._id}`}>
              <View style={styles.badgeRow}>
                <Text style={styles.taskBadge}>CÔNG VIỆC</Text>
                <Text style={styles.projectLabel}>
                  {projectNameOf(task.project, projects)}
                </Text>
                {overlappingTaskIds.has(task._id) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Xem lịch trùng với ${task.title}`}
                    onPress={() => showOverlapsFor(task)}
                    hitSlop={6}
                    style={styles.overlapBadge}
                  >
                    <Text style={styles.overlapText}>! Trùng giờ</Text>
                  </Pressable>
                )}
              </View>
              <Text style={styles.cardTitle}>{task.title}</Text>
              {!!task.description && (
                <Text style={styles.note}>{task.description}</Text>
              )}
              <Text>
                Bắt đầu:{" "}
                {startsAt !== null ? formatViDateTime(startsAt) : "Chưa đặt"}
              </Text>
              <Text>
                Kết thúc: {dueAt !== null ? formatViDateTime(dueAt) : "Chưa đặt"} ·{" "}
                {taskStatusLabels[effectiveTaskStatus(task)]}
              </Text>
              <View style={styles.wrap}>
                {actionButton(
                  canEditTask(task) ? "Xem / sửa" : "Xem",
                  () => onOpenTask(task),
                  true,
                )}
                {!!fixedProjectId &&
                  onDeleteTask &&
                  canEditTask(task) &&
                  actionButton("Xóa", () => onDeleteTask(task), true)}
              </View>
            </View>
          );
        }
        const { event } = item;
        const deadline = event.kind === "project_deadline";
        const fromGoogle = event.source === "google";
        const googleTask = event.googleTaskStatus;
        return (
          <View style={styles.card} key={`event-${event._id}`}>
            <View style={styles.badgeRow}>
              <Text style={[styles.eventBadge, deadline && styles.deadlineBadge]}>
                {deadline ? "DEADLINE" : googleTask ? "NHIỆM VỤ" : "SỰ KIỆN"}
              </Text>
              <Text style={styles.projectLabel}>
                {googleTask ? "Google Tasks" : fromGoogle ? "Google Calendar" : projectNameOf(event.project, projects)}
              </Text>
            </View>
            <Text style={styles.cardTitle}>{event.title}</Text>
            <Text>
              {googleTask ? (googleTask === "completed" ? "Đã hoàn thành" : "Chưa hoàn thành")
                : deadline ? "Hạn chót " + formatViDateTime(event.startsAt) : event.allDay
                ? "Cả ngày"
                : `${formatViDateTime(event.startsAt)} – ${formatViDateTime(event.endsAt)}`}
            </Text>
            {!!event.note && <Text style={styles.note}>{event.note}</Text>}
            {!!event.reminderOffsets?.length && (
              <Text style={styles.muted}>
                Nhắc:{" "}
                {event.reminderOffsets
                  .map(
                    (offset) =>
                      deadline && offset === 0 ? "Khi đến hạn" : REMINDER_OPTIONS.find(([value]) => value === offset)?.[1],
                  )
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            )}
            <View style={styles.wrap}>
              {fromGoogle && event.googleUrl && actionButton("Mở trên Google", async () => {
                try { await Linking.openURL(event.googleUrl!); }
                catch { onError("Không mở được mục này trên Google."); }
              }, true)}
              {!fixedProjectId && calendarProjectId(event.project) ? (
                actionButton(
                  "Mở lịch dự án",
                  () => onOpenProjectEvent?.(event),
                  true,
                  !onOpenProjectEvent,
                )
              ) : !readOnly && canManageEvents && (!fromGoogle || !!event.googleRevision) ? (
                <>
                  {actionButton("Sửa", () => beginEdit(event), true)}
                  {actionButton("Xóa", () => confirmDeleteEvent(event), true)}
                </>
              ) : null}
            </View>
          </View>
        );
      })}

      <EventEditorModal editor={editor} selectedDay={selectedDay} />
    </View>
  );
}
