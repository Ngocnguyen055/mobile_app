import { uiCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  CALENDAR_SCOPE_OPTIONS,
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
  ENGLISH_WEEKDAY_LABELS,
  WEEKDAY_LABELS,
  buildMonthGrid,
  buildWeekDays,
  dateKey,
  formatViDate,
  formatViDateTime,
  formatWeekdayDate,
  formatViTime,
  moveCalendarDate,
  sameDay,
  type CalendarMode,
} from "../../utils/calendar.ts";
import {
  agendaNowIndex,
  agendaSlot,
  type AgendaSlot,
  calendarAgenda,
  calendarEventTimeLabel,
  calendarOverlaps,
  calendarTaskEntries,
  occursBetween,
  taskOccursBetween,
} from "../../utils/calendarAgenda.ts";
import { REMINDER_OPTIONS } from "../ui/ReminderSelect.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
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
  onScopeChange?: (scope: CalendarScope) => void;
  onRefresh?: () => void;
  /** Lets the screen float a single "add" button outside the scrolling content. */
  onRegisterAdd?: (action: { label: string; onPress: () => void } | null) => void;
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
export default function CalendarPanel({
  tasks,
  events,
  projects,
  scope = "all",
  onScopeChange,
  onRefresh,
  onRegisterAdd,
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
  const { language } = useLanguage();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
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
    onInitialEventHandled: () => onInitialEventHandled?.(),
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
  const canAddEvent = !readOnly && canManageEvents && permissions.canCreateEvent && mode !== "year";
  const addLabel = fixedProjectId ? uiCopy("Thêm mục vào lịch dự án") : uiCopy("Thêm sự kiện");
  const beginNewRef = useRef(beginNew);
  beginNewRef.current = beginNew;
  useEffect(() => {
    if (!onRegisterAdd) return;
    onRegisterAdd(canAddEvent ? { label: addLabel, onPress: () => beginNewRef.current() } : null);
    return () => onRegisterAdd(null);
  }, [onRegisterAdd, canAddEvent, addLabel]);
  const eventButton = canAddEvent && !onRegisterAdd && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={addLabel}
      onPress={beginNew}
      style={({ pressed }) => [styles.addEventButton, pressed && styles.addEventButtonPressed]}
    >
      <Icon name="plus" color={colors.onAccent} size={17} />
      <Text style={styles.addEventText}>{fixedProjectId ? uiCopy("Thêm mục") : uiCopy("Sự kiện")}</Text>
    </Pressable>
  );
  const scopeFiltered = !fixedProjectId && scope !== "all";
  const openViewMenu = () => showDialog(uiCopy("Chế độ xem lịch"), undefined, [
    ...calendarModeOptions.map(([value, label]) => ({
      text: (value === mode ? "✓ " : "") + uiCopy(label),
      style: value === mode ? "default" as const : "secondary" as const, onPress: () => setMode(value),
    })),
    ...(!isToday ? [{ text: uiCopy("Về hôm nay"), style: "secondary" as const, onPress: () => setSelectedDay(new Date()) }] : []),
    ...(onRefresh ? [{ text: uiCopy("Làm mới lịch"), style: "secondary" as const, onPress: onRefresh }] : []),
    { text: uiCopy("Đóng"), style: "cancel" as const },
  ]);
  const openScopeMenu = () => onScopeChange && showDialog(uiCopy("Phạm vi lịch"), undefined, [
    ...CALENDAR_SCOPE_OPTIONS.map(([value, label]) => ({
      text: (value === scope ? "✓ " : "") + uiCopy(label),
      style: value === scope ? "default" as const : "secondary" as const, onPress: () => onScopeChange(value),
    })),
    { text: uiCopy("Đóng"), style: "cancel" as const },
  ]);
  const openEvent = (event: CalendarEvent) => {
    const fromGoogle = event.source === "google";
    const projectEvent = !fixedProjectId && !!calendarProjectId(event.project);
    const editable = !readOnly && !projectEvent && (!fromGoogle || !!event.googleRevision);
    const source = event.googleTaskStatus ? "Google Tasks" : fromGoogle ? "Google Calendar" : projectNameOf(event.project, projects);
    const reminders = (event.reminderOffsets ?? []).map((offset) => {
      if (event.kind === "project_deadline" && offset === 0) return uiCopy("Khi đến hạn");
      const label = REMINDER_OPTIONS.find(([value]) => value === offset)?.[1];
      return label ? uiCopy(label) : undefined;
    }).filter(Boolean).join(", ");
    const details = [
      `${calendarEventTimeLabel(event)} · ${source}`,
      event.googleTaskStatus ? (event.googleTaskStatus === "completed" ? uiCopy("Đã hoàn thành") : uiCopy("Chưa hoàn thành")) : "",
      event.location ? uiCopy("Địa điểm {0}", event.location) : "",
      event.note ?? "",
      reminders ? `${uiCopy("Nhắc:")} ${reminders}` : "",
    ].filter(Boolean).join("\n");
    showDialog(event.title, details, [
      ...(fromGoogle && event.googleUrl ? [{ text: uiCopy("Mở trên Google"), onPress: async () => {
        try { await Linking.openURL(event.googleUrl!); }
        catch { onError(uiCopy("Không mở được mục này trên Google.")); }
      } }] : []),
      ...(projectEvent && onOpenProjectEvent ? [{ text: uiCopy("Mở lịch dự án"), onPress: () => onOpenProjectEvent(event) }] : []),
      ...(editable && canManageEvents ? [{ text: uiCopy("Sửa"), onPress: () => beginEdit(event) }] : []),
      ...(editable && (project?.permissions.deleteEvents ?? canManageEvents)
        ? [{ text: uiCopy("Xóa"), style: "destructive" as const, onPress: () => confirmDeleteEvent(event) }] : []),
      { text: uiCopy("Đóng"), style: "cancel" as const },
    ]);
  };
  const openTask = (task: Task) => {
    if (fixedProjectId && onDeleteTask && canEditTask(task)) {
      showDialog(task.title, uiCopy(taskStatusLabels[effectiveTaskStatus(task)]), [
        { text: uiCopy("Xem / sửa"), onPress: () => onOpenTask(task) },
        { text: uiCopy("Xóa"), style: "destructive", onPress: () => onDeleteTask(task) },
        { text: uiCopy("Đóng"), style: "cancel" },
      ]);
    } else onOpenTask(task);
  };
  const nowIndex = mode === "year" ? -1 : agendaNowIndex(agenda, selectedDay);
  const nowLine = (
    <View key="now" style={styles.nowRow} accessibilityLabel={uiCopy("Bây giờ {0}", formatViTime(Date.now()))}>
      <Text style={styles.nowTime}>{formatViTime(Date.now())}</Text>
      <View style={styles.nowDot} />
      <View style={styles.nowLine} />
    </View>
  );
  const slotLabel = (slot: AgendaSlot) =>
    slot.kind === "allDay" ? uiCopy("Cả ngày")
      : slot.kind === "continues" ? uiCopy("Tiếp")
        : formatViTime(slot.at!);
  const agendaRows = agenda.map((item) => {
    const slot = agendaSlot(item, selectedDay);
    if (item.type === "task") {
      const { task, dueAt } = item.task;
      const status = effectiveTaskStatus(task);
      const overdue = status === "overdue";
      const meta = [
        dueAt !== null ? (sameDay(dueAt, selectedDay) ? uiCopy("Hạn {0}", formatViTime(dueAt)) : uiCopy("Hạn {0}", formatViDateTime(dueAt))) : "",
        projectNameOf(task.project, projects),
      ].filter(Boolean).join(" · ");
      return (
        <Pressable key={`task-${task._id}`} accessibilityRole="button"
          accessibilityLabel={[uiCopy("Công việc"), task.title, slotLabel(slot), meta, uiCopy(taskStatusLabels[status])].join(". ")}
          onPress={() => openTask(task)} style={({ pressed }) => [styles.agendaRow, pressed && styles.agendaRowPressed]}>
          <Text style={[styles.agendaTime, slot.kind !== "start" && styles.agendaTimeSoft]}>{slotLabel(slot)}</Text>
          <View style={[styles.agendaBar, { backgroundColor: overdue ? colors.danger : colors.taskBar }]} />
          <View style={styles.agendaCopy}>
            <View style={styles.agendaTitleRow}>
              <Icon name={task.status === "done" ? "check-circle" : "circle"} size={15} color={task.status === "done" ? colors.success : colors.textSoft} />
              <Text style={[styles.agendaTitle, task.status === "done" && styles.agendaDone]}>{task.title}</Text>
            </View>
            <Text style={[styles.agendaMeta, overdue && styles.agendaDanger]}>{overdue ? `${uiCopy("Quá hạn")} · ${meta}` : meta}</Text>
            {overlapBadge(`task-${task._id}`, task.title)}
          </View>
        </Pressable>
      );
    }
    const { event } = item;
    const deadline = event.kind === "project_deadline";
    const fromGoogle = event.source === "google";
    const source = event.googleTaskStatus ? "Google Tasks" : fromGoogle ? "Google Calendar" : event.location || projectNameOf(event.project, projects);
    const meta = [deadline ? calendarEventTimeLabel(event) : slot.kind === "start" ? calendarEventTimeLabel(event) : "", source].filter(Boolean).join(" · ");
    return (
      <Pressable key={`event-${event._id}`} accessibilityRole="button"
        accessibilityLabel={[deadline ? "Deadline" : uiCopy("Sự kiện"), event.title, slotLabel(slot), meta].join(". ")}
        onPress={() => openEvent(event)} style={({ pressed }) => [styles.agendaRow, pressed && styles.agendaRowPressed]}>
        <Text style={[styles.agendaTime, slot.kind !== "start" && styles.agendaTimeSoft]}>{slotLabel(slot)}</Text>
        <View style={[styles.agendaBar, { backgroundColor: deadline ? colors.warning : colors.eventBar }]} />
        <View style={styles.agendaCopy}>
          <View style={styles.agendaTitleRow}>
            {(deadline || fromGoogle) && <Icon name={deadline ? "flag" : "globe"} size={14} color={deadline ? colors.warning : colors.textSoft} />}
            <Text style={styles.agendaTitle}>{event.title}</Text>
          </View>
          {!!meta && <Text style={styles.agendaMeta}>{meta}</Text>}
          {overlapBadge(`event-${event._id}`, event.title)}
        </View>
      </Pressable>
    );
  });
  if (nowIndex >= 0) agendaRows.splice(nowIndex, 0, nowLine);
  const weekDays = buildWeekDays(selectedDay);
  const todayKey = dateKey(new Date());
  const weekdayNames = language === "en" ? ENGLISH_WEEKDAY_LABELS : WEEKDAY_LABELS;
  const dateStrip = (
    <View style={styles.dateStrip} accessibilityRole="tablist" accessibilityLabel={uiCopy("Chọn ngày trong tuần")}>
      {weekDays.map((day, index) => {
        const key = dateKey(day);
        const selected = key === selectedDayKey;
        const today = key === todayKey;
        const busy = taskEntries.some((entry) => taskOccursBetween(entry, key)) || visibleEvents.some((event) => occursBetween(event, key, key));
        return (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected }}
            accessibilityLabel={[formatWeekdayDate(day, language), today ? uiCopy("Hôm nay") : "", busy ? uiCopy("có lịch") : ""].filter(Boolean).join(", ")}
            onPress={() => setSelectedDay(day)} style={styles.stripDay}>
            <Text style={[styles.stripWeekday, today && styles.stripToday]}>{weekdayNames[index]}</Text>
            <View style={[styles.stripNumber, today && !selected && styles.stripTodayRing, selected && styles.stripSelected]}>
              <Text style={[styles.stripNumberText, today && styles.stripToday, selected && styles.stripSelectedText]}>{Number(key.slice(-2))}</Text>
            </View>
            <View style={[styles.stripDot, busy && !selected && styles.stripDotBusy]} />
          </Pressable>
        );
      })}
    </View>
  );
  const headerTitle = mode === "year" ? uiCopy("Năm {0}", selectedYear)
    : uiCopy("Tháng {0}", Number(selectedDayKey.slice(5, 7))) + (selectedYear === todayKey.slice(0, 4) ? "" : ` ${selectedYear}`);
  const periodLabel = mode === "day" ? uiCopy("ngày") : mode === "week" ? uiCopy("tuần") : mode === "month" ? uiCopy("tháng") : uiCopy("năm");

  return (
    <View style={[styles.container, isLargeScreen && styles.calendarSplit]}>
      <View style={[styles.calendarCard, isLargeScreen && styles.calendarMaster]}>
        <View style={styles.calendarHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("{0}, đổi chế độ xem lịch", headerTitle)}
            onPress={openViewMenu} style={({ pressed }) => [styles.monthButton, pressed && styles.addEventButtonPressed]}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.calendarTitle}>{headerTitle}</Text>
            <Icon name="chevron-down" size={20} color={colors.text} />
          </Pressable>
          <IconButton compact icon="chevron-left" label={uiCopy("Kỳ lịch trước")} onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, -1))} />
          <IconButton compact icon="chevron-right" label={uiCopy("Kỳ lịch sau")} onPress={() => setSelectedDay((current) => moveCalendarDate(current, mode, 1))} />
          {onScopeChange && !fixedProjectId && <View>
            <IconButton compact icon="filter" label={uiCopy("Phạm vi lịch") + ": " + uiCopy(CALENDAR_SCOPE_OPTIONS.find(([value]) => value === scope)?.[1] ?? "")} onPress={openScopeMenu} />
            {scopeFiltered && <View pointerEvents="none" style={styles.filterDot} />}
          </View>}
        </View>
        {scopeFiltered && (
          <Pressable accessibilityRole="button" onPress={() => onScopeChange?.("all")} style={styles.scopeChip}>
            <Text style={styles.scopeChipText}>{uiCopy("Đang lọc: {0}", uiCopy(CALENDAR_SCOPE_OPTIONS.find(([value]) => value === scope)?.[1] ?? ""))}</Text>
            <Icon name="x" size={14} color={colors.primaryDark} />
          </Pressable>
        )}
        {mode === "week" && dateStrip}
        {(mode === "month" || mode === "year") && (
          <CalendarGrid
            mode={mode}
            selectedDay={selectedDay}
            taskEntries={taskEntries}
            visibleEvents={visibleEvents}
            showTaskOverlaps={showTaskOverlaps}
            setSelectedDay={setSelectedDay}
            setMode={setMode}
          />
        )}
        {mode === "year" && (
          <Text style={styles.muted}>{uiCopy("{0} công việc · {1} mục lịch trong {2}", periodTasks, periodEvents, periodLabel)}</Text>
        )}
      </View>

      {mode !== "year" && <View style={[styles.agendaPane, isLargeScreen && styles.agendaPaneWide]}>
        <View style={styles.agendaHeader}>
          <View style={styles.calendarTitleWrap}>
            <Text accessibilityRole="header" style={styles.selectedTitle}>
              {isToday ? uiCopy("Hôm nay") : selectedDate.split(",")[0]}
            </Text>
            <Text style={styles.selectedSubtitle}>{selectedDate}</Text>
          </View>
          {eventButton}
        </View>
        {onCreateTask && (
          <Pressable accessibilityRole="button" onPress={() => onCreateTask(selectedDay)} style={styles.textAction}>
            <Icon name="plus" size={16} color={colors.primary} />
            <Text style={styles.textActionLabel}>{uiCopy("Lập công việc cho ngày này")}</Text>
          </Pressable>
        )}
        {overlappingIds.size > 0 && (
          <View style={styles.overlapSummary}>
            <Icon name="alert-triangle" size={15} color={colors.warning} />
            <Text style={styles.overlapText}>{overlappingIds.size} {uiCopy("mục lịch trùng giờ")}</Text>
          </View>
        )}
        {!agenda.length && (
          <Text style={styles.emptyAgenda}>{uiCopy("Chưa có lịch trong ngày này")}</Text>
        )}
        {agendaRows}
      </View>}
      <EventEditorModal editor={editor} selectedDay={selectedDay} />
    </View>
  );
}
