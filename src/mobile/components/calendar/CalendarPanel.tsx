import { uiCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  Text,
  useWindowDimensions,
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
  formatWeekdayDate,
  formatViTime,
  moveCalendarDate,
  sameDay,
  type CalendarMode,
} from "../../utils/calendar.ts";
import {
  calendarAgenda,
  calendarEventTimeLabel,
  calendarOverlaps,
  calendarTaskEntries,
  occursBetween,
  taskOccursBetween,
} from "../../utils/calendarAgenda.ts";
import { REMINDER_OPTIONS } from "../ui/ReminderSelect.tsx";
import Button from "../ui/Button.tsx";
import { CardGrid, MetricCard } from "../ui/Dashboard.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import SegmentedControl from "../ui/SegmentedControl.tsx";
import CalendarGrid from "./CalendarGrid.tsx";
import EventEditorModal from "./EventEditorModal.tsx";
import { calendarModeOptions } from "../../services/appPreferences.ts";
import { errorMessage } from "../../utils/errors.ts";
import { useDialog } from "../ui/DialogProvider.tsx";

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
  if (!value) return uiCopy("Cá nhân");
  if (typeof value !== "string") return value.name;
  return projects.find((project) => project._id === value)?.name || uiCopy("Dự án");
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
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const fixedProjectId = project?._id;
  const [mode, setMode] = useState<CalendarMode>(initialMode);
  const [selectedDay, setSelectedDay] = useState(new Date());
  const [dayAgendaExpanded, setDayAgendaExpanded] = useState(false);
  const useDaySummary = !isLargeScreen && (mode === "month" || mode === "week");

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
  const selectedEvents = agenda.flatMap((item) => item.type === "event" ? [item.event] : []);
  const periodDays = mode === "month" ? buildMonthGrid(selectedDay).filter((day) => day !== null)
    : mode === "week" ? buildWeekDays(selectedDay) : [];
  const periodStart = periodDays[0] ? dateKey(periodDays[0]) : selectedYear + "-01-01";
  const periodEnd = periodDays.length ? dateKey(periodDays[periodDays.length - 1]) : selectedYear + "-12-31";
  const showPeriodSummary = mode !== "day";
  const periodTasks = showPeriodSummary ? taskEntries.filter((entry) => taskOccursBetween(entry, periodStart, periodEnd)).length : 0;
  const periodEvents = showPeriodSummary ? visibleEvents.filter((event) => occursBetween(event, periodStart, periodEnd)).length : 0;
  // The personal feed contains tasks assigned to the signed-in user across projects.
  const showTaskOverlaps = !fixedProjectId && scope !== "personal";
  const overlaps = mode === "year" ? [] : calendarOverlaps(showTaskOverlaps ? selectedTasks : [], selectedEvents, selectedDay);
  const overlappingIds = new Set(overlaps.flatMap(({ first, second }) => [
    `${first.type}-${first.value._id}`, `${second.type}-${second.value._id}`,
  ]));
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
    onInitialEventHandled: () => {
      setDayAgendaExpanded(true);
      onInitialEventHandled?.();
    },
    onSaveEvent,
  });
  const { beginNew, beginEdit } = editor;

  const confirmDeleteEvent = (event: CalendarEvent) =>
    showDialog(event.source === "google" ? uiCopy("Xóa sự kiện trên Google Calendar?") : uiCopy("Xóa sự kiện?"), event.title, [
      { text: uiCopy("Hủy"), style: "cancel" },
      {
        text: uiCopy("Xóa"),
        style: "destructive",
        onPress: async () => {
          try { await onDeleteEvent(event); }
          catch (error) { onError(errorMessage(error)); }
        },
      },
    ]);
  const canEditTask = (task: Task) => {
    const projectId = calendarProjectId(task.project);
    const taskProject = project ?? projects.find((row) => row._id === projectId);
    return !readOnly && !!taskProject && canManageTask(taskProject, task);
  };
  const showOverlapsFor = (id: string, title: string) => {
    const details = overlaps.flatMap(({ first, second, start, end }) => {
      const other = `${first.type}-${first.value._id}` === id ? second
        : `${second.type}-${second.value._id}` === id ? first : null;
      if (!other) return [];
      const interval = `${formatViTime(start)}–${formatViTime(end)}`;
      const scopeLabel = other.type === "event" && other.value.source === "google"
        ? "Google Calendar" : projectNameOf(other.value.project, projects);
      return [`${interval} · ${other.value.title} (${scopeLabel})`];
    });
    showDialog(uiCopy("Trùng giờ · {0}", title), [formatViDate(selectedDay), ...details].join("\n\n"),
      undefined, { tone: "warning", icon: "clock" });
  };
  const overlapBadge = (id: string, title: string) => overlappingIds.has(id) && (
    <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Xem lịch trùng với {0}", title)}
      onPress={() => showOverlapsFor(id, title)} hitSlop={6} style={styles.overlapBadge}>
      <Text style={styles.overlapText}>{uiCopy("! Trùng giờ")}</Text>
    </Pressable>
  );

  const selectedDate = formatWeekdayDate(selectedDay, language);
  const isToday = sameDay(selectedDay, new Date());
  const eventButton = !readOnly && canManageEvents && permissions.canCreateEvent && mode !== "year" && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={fixedProjectId ? uiCopy("Thêm mục vào lịch dự án") : uiCopy("Thêm sự kiện")}
      onPress={beginNew}
      style={({ pressed }) => [
        styles.addEventButton,
        pressed && styles.addEventButtonPressed,
      ]}
    >
      <Icon name="plus" color={colors.onWorkspace} size={17} />
      <Text style={styles.addEventText}>{fixedProjectId ? uiCopy("Thêm mục") : uiCopy("Sự kiện")}</Text>
    </Pressable>
  );
  const periodDetails = (
    <View style={styles.periodDetails}>
      <View style={styles.legend}>
        <Text style={styles.legendTask}>{uiCopy("● Công việc")}</Text>
        <Text style={styles.legendEvent}>{uiCopy("◆ Sự kiện")}</Text>
        {visibleEvents.some((event) => event.kind === "project_deadline") && <Text style={styles.legendOverlap}>▲ Deadline</Text>}
        {mode !== "year" && <>
          <Text style={styles.legendOverdue}>{t("■ Việc quá hạn", "■ Overdue tasks")}</Text>
          <Text style={styles.legendOverlap}>{uiCopy("! Trùng giờ")}</Text>
        </>}
      </View>
      {showPeriodSummary && mode !== "year" && (
        <Text style={styles.muted}>{periodTasks} {uiCopy("công việc ·")} {periodEvents} {uiCopy("mục lịch trong")} {mode === "week" ? uiCopy("tuần") : uiCopy("tháng")}</Text>
      )}
    </View>
  );

  return (
    <View style={[styles.container, isLargeScreen && styles.calendarSplit]}>
      <View style={[styles.calendarCard, isLargeScreen && styles.calendarMaster]}>
        <View style={styles.calendarHeader}>
          <View style={styles.calendarTitleWrap}>
            <Text accessibilityRole="header" style={styles.calendarTitle}>
              {formatViCalendarTitle(selectedDay, mode)}
            </Text>
            {!sameDay(selectedDay, new Date()) && (
              <Pressable accessibilityRole="button" onPress={() => setSelectedDay(new Date())} style={styles.todayButton}>
                <Text style={styles.todayLabel}>{uiCopy("Về hôm nay")}</Text>
              </Pressable>
            )}
          </View>
          <IconButton icon="chevron-left" label={uiCopy("Kỳ lịch trước")} onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, -1))} />
          <IconButton icon="chevron-right" label={uiCopy("Kỳ lịch sau")} onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, 1))} />
        </View>
        <SegmentedControl label={uiCopy("Chế độ xem lịch")} options={calendarModeOptions} value={mode} onChange={setMode} />
        <CalendarGrid
          mode={mode}
          selectedDay={selectedDay}
          taskEntries={taskEntries}
          visibleEvents={visibleEvents}
          showTaskOverlaps={showTaskOverlaps}
          setSelectedDay={setSelectedDay}
          setMode={setMode}
        />
        {useDaySummary && (
          <View style={styles.daySummary}>
            <View style={styles.agendaHeader}>
              <View style={styles.calendarTitleWrap}>
                <Text accessibilityRole="header" style={styles.daySummaryTitle}>{isToday ? uiCopy("Hôm nay · {0}", selectedDate) : selectedDate}</Text>
                <Text style={styles.muted}>
                  {selectedTasks.length} {t("công việc", selectedTasks.length === 1 ? "task" : "tasks")}
                  {" · "}{selectedEvents.length} {t("mục lịch", selectedEvents.length === 1 ? "calendar item" : "calendar items")}
                </Text>
              </View>
              {eventButton}
            </View>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: dayAgendaExpanded }}
              onPress={() => setDayAgendaExpanded((expanded) => !expanded)}
              style={({ pressed }) => [styles.dayAgendaToggle, pressed && styles.addEventButtonPressed]}>
              <Text style={styles.dayAgendaToggleLabel}>{dayAgendaExpanded ? t("Thu gọn lịch ngày", "Hide daily agenda") : t("Xem lịch ngày này", "View this day’s agenda")}</Text>
              <Icon name={dayAgendaExpanded ? "chevron-up" : "chevron-down"} size={17} color={colors.primaryDark} />
            </Pressable>
          </View>
        )}
        {(!useDaySummary || !dayAgendaExpanded) && periodDetails}
      </View>

      {(!useDaySummary || dayAgendaExpanded) && <View style={[styles.container, isLargeScreen && styles.agendaPane]}>
      {!useDaySummary && <View style={styles.agendaHeader}>
        <View style={styles.calendarTitleWrap}>
          <Text accessibilityRole="header" style={styles.selectedTitle}>
            {mode === "year" ? uiCopy("Tổng quan năm {0}", selectedYear) : isToday ? uiCopy("Hôm nay") : selectedDate}
          </Text>
          {mode !== "year" && isToday && (
            <Text style={styles.muted}>{selectedDate}</Text>
          )}
        </View>
        {eventButton}
      </View>}

      {onCreateTask && mode !== "year" && (
        <View style={styles.wrap}>
          <Button icon="check-square" label={uiCopy("Lập công việc cho ngày này")} secondary onPress={() => onCreateTask(selectedDay)} />
        </View>
      )}
      {mode === "year" && (
        <CardGrid columns={2}>
          <MetricCard compact label={uiCopy("Công việc trong năm")} value={periodTasks} icon="check-square" />
          <MetricCard compact label={uiCopy("Mục lịch trong năm")} value={periodEvents} icon="calendar" tone="plum" />
        </CardGrid>
      )}
      {mode !== "year" && !agenda.length && (
        <EmptyState icon="calendar" title={uiCopy("Chưa có lịch trong ngày này")} />
      )}
      {overlappingIds.size > 0 && (
        <View style={styles.overlapSummary}>
          <Text style={styles.overlapText}>{overlappingIds.size} {uiCopy("mục lịch trùng giờ")}</Text>
        </View>
      )}
      {agenda.map((item) => {
        if (item.type === "task") {
          const { task, startsAt, dueAt } = item.task;
          return (
            <View style={styles.card} key={`task-${task._id}`}>
              <View style={styles.badgeRow}>
                <Text style={styles.taskBadge}>{uiCopy("CÔNG VIỆC")}</Text>
                <Text style={styles.projectLabel}>
                  {projectNameOf(task.project, projects)}
                </Text>
                {overlapBadge(`task-${task._id}`, task.title)}
              </View>
              <Text style={styles.cardTitle}>{task.title}</Text>
              {!!task.description && (
                <Text style={styles.note}>{task.description}</Text>
              )}
              <Text>{uiCopy("Bắt đầu:")}{" "}
                {startsAt !== null ? formatViDateTime(startsAt) : uiCopy("Chưa đặt")}
              </Text>
              <Text>{uiCopy("Kết thúc:") + " "}{dueAt !== null ? formatViDateTime(dueAt) : uiCopy("Chưa đặt")} ·{" "}
                {uiCopy(taskStatusLabels[effectiveTaskStatus(task)])}
              </Text>
              <View style={styles.wrap}>
                {actionButton(
                  canEditTask(task) ? uiCopy("Xem / sửa") : uiCopy("Xem"),
                  () => onOpenTask(task),
                  true,
                )}
                {!!fixedProjectId &&
                  onDeleteTask &&
                  canEditTask(task) &&
                  actionButton(uiCopy("Xóa"), () => onDeleteTask(task), true)}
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
                {deadline ? "DEADLINE" : googleTask ? uiCopy("NHIỆM VỤ") : uiCopy("SỰ KIỆN")}
              </Text>
              <Text style={styles.projectLabel}>
                {googleTask ? "Google Tasks" : fromGoogle ? "Google Calendar" : projectNameOf(event.project, projects)}
              </Text>
              {overlapBadge(`event-${event._id}`, event.title)}
            </View>
            <Text style={styles.cardTitle}>{event.title}</Text>
            <View style={styles.eventMetaRow}>
              <Icon name={event.allDay ? "calendar" : "clock"} size={15} />
              <Text style={styles.eventTime}>{calendarEventTimeLabel(event)}</Text>
            </View>
            {!!googleTask && <Text style={styles.muted}>{googleTask === "completed" ? uiCopy("Đã hoàn thành") : uiCopy("Chưa hoàn thành")}</Text>}
            {!!event.location && (
              <View style={styles.eventMetaRow}>
                <Icon name="map-pin" size={15} />
                <Text style={styles.eventLocation} accessibilityLabel={uiCopy("Địa điểm {0}", event.location)}>{event.location}</Text>
              </View>
            )}
            {!!event.note && <Text style={styles.note}>{event.note}</Text>}
            {!!event.reminderOffsets?.length && (
              <Text style={styles.muted}>{uiCopy("Nhắc:")}{" "}
                {event.reminderOffsets
                  .map((offset) => {
                    if (deadline && offset === 0) return uiCopy("Khi đến hạn");
                    const label = REMINDER_OPTIONS.find(([value]) => value === offset)?.[1];
                    return label ? uiCopy(label) : undefined;
                  })
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            )}
            <View style={styles.wrap}>
              {fromGoogle && event.googleUrl && actionButton(uiCopy("Mở trên Google"), async () => {
                try { await Linking.openURL(event.googleUrl!); }
                catch { onError(uiCopy("Không mở được mục này trên Google.")); }
              }, true)}
              {!fixedProjectId && calendarProjectId(event.project) ? (
                actionButton(
                  uiCopy("Mở lịch dự án"),
                  () => onOpenProjectEvent?.(event),
                  true,
                  !onOpenProjectEvent,
                )
              ) : !readOnly && (!fromGoogle || !!event.googleRevision) ? (
                <>
                  {canManageEvents && actionButton(uiCopy("Sửa"), () => beginEdit(event), true)}
                  {(project?.permissions.deleteEvents ?? canManageEvents) && actionButton(uiCopy("Xóa"), () => confirmDeleteEvent(event), true)}
                </>
              ) : null}
            </View>
          </View>
        );
      })}

      </View>}
      {useDaySummary && dayAgendaExpanded && periodDetails}
      <EventEditorModal editor={editor} selectedDay={selectedDay} />
    </View>
  );
}
