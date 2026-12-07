import {
  Pressable,
  Text,
  View
} from "react-native";
import { styles } from "../../styles/calendar.ts";
import type { CalendarEvent } from "../../types/api.ts";
import {
  WEEKDAY_LABELS,
  buildMonthGrid,
  buildWeekDays,
  buildYearMonths,
  dateKey,
  formatViDate,
  type CalendarMode,
} from "../../utils/calendar.ts";

import {
  hasCalendarTaskOverlap,
  occursBetween,
  occursOn,
  taskOccursBetween,
  type CalendarTaskEntry,
} from "../../utils/calendarAgenda.ts";
type Props = {
  mode: CalendarMode;
  selectedDay: Date;
  taskEntries: CalendarTaskEntry[];
  visibleEvents: CalendarEvent[];
  showTaskOverlaps: boolean;
  setSelectedDay: (day: Date) => void;
  setMode: (mode: CalendarMode) => void
};
export default function CalendarGrid({
  mode,
  selectedDay,
  taskEntries,
  visibleEvents,
  showTaskOverlaps,
  setSelectedDay,
  setMode,
}: Props) {
  const cells =
    mode === "year"
      ? []
      : mode === "month"
        ? buildMonthGrid(selectedDay)
        : mode === "week"
          ? buildWeekDays(selectedDay)
          : [selectedDay];
  const yearMonths = buildYearMonths(selectedDay);
  const selectedKey = dateKey(selectedDay);
  const todayKey = dateKey(new Date());
  const now = Date.now();

  return (<>
    {(mode === "week" || mode === "month") && (
      <View style={styles.weekHeader}>
        {WEEKDAY_LABELS.map((label, index) => (
          <Text
            key={label}
            style={[styles.weekLabel, index === 6 && styles.sunday]}
          >
            {label}
          </Text>
        ))}
      </View>
    )}
    {mode === "year" ? (
      <View style={styles.yearGrid}>
        {yearMonths.map((month, index) => {
          const monthKey = dateKey(month).slice(0, 7);
          const taskItems = taskEntries.filter((entry) =>
            taskOccursBetween(entry, `${monthKey}-01`, `${monthKey}-31`),
          );
          const eventItems = visibleEvents.filter((event) =>
            occursBetween(event, `${monthKey}-01`, `${monthKey}-31`),
          );
          const deadlines = eventItems.filter((event) => event.kind === "project_deadline").length;
          const currentMonth = todayKey.slice(0, 7) === monthKey;
          return (
            <Pressable
              key={monthKey}
              accessibilityRole="button"
              accessibilityLabel={`Tháng ${index + 1}, ${taskItems.length} công việc, ${eventItems.length - deadlines} sự kiện, ${deadlines} mốc deadline`}
              onPress={() => {
                setSelectedDay(month);
                setMode("month");
              }}
              style={[
                styles.yearMonthCell,
                currentMonth && styles.yearCurrentMonth,
              ]}
            >
              <Text
                style={[
                  styles.yearMonthText,
                  currentMonth && styles.yearCurrentMonthText,
                ]}
              >
                Tháng {index + 1}
              </Text>
              <View style={styles.dotRow}>
                {!!taskItems.length && <Text style={styles.dot}>●</Text>}
                {eventItems.length > deadlines && (
                  <Text style={[styles.dot, styles.eventDot]}>◆</Text>
                )}
                {deadlines > 0 && <Text style={[styles.dot, styles.deadlineDot]}>▲</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
    ) : (
      <View style={styles.calendarGrid}>
        {cells.map((day, index) => {
          if (!day)
            return <View key={`empty-${index}`} style={styles.emptyDay} />;
          const dayKey = dateKey(day);
          const isSelected = dayKey === selectedKey;
          const taskItems = taskEntries.filter((entry) => taskOccursBetween(entry, dayKey));
          const eventItems = visibleEvents.filter((event) =>
            occursOn(event, day),
          );
          const deadlines = eventItems.filter((event) => event.kind === "project_deadline").length;
          const overdue = taskItems.some(({ task, dueAt, endDay }) =>
            task.status !== "done" && dueAt !== null && dueAt < now && endDay === dayKey,
          );
          const overlap = showTaskOverlaps && taskItems.length > 1 && hasCalendarTaskOverlap(taskItems, day);
          return (
            <Pressable
              key={dayKey}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${formatViDate(day)}, ${taskItems.length} công việc, ${eventItems.length - deadlines} sự kiện, ${deadlines} mốc deadline${overlap ? ", có việc trùng giờ" : ""}`}
              onPress={() => setSelectedDay(day)}
              style={[
                styles.dayCell,
                mode === "day" && styles.singleDayCell,
                isSelected && styles.selectedDay,
              ]}
            >
              <View style={[
                styles.dayMarker,
                dayKey === todayKey && !isSelected && styles.todayCell,
                isSelected && styles.selectedDayMarker,
              ]}>
                <Text style={[styles.dayNumber, isSelected && styles.selectedDayText]}>
                  {Number(dayKey.slice(-2))}
                </Text>
              </View>
              <View style={styles.dotRow}>
                {!!taskItems.length && (
                  <Text style={[styles.dot, overdue && styles.overdueDot]}>
                    ●
                  </Text>
                )}
                {eventItems.length > deadlines && (
                  <Text style={[styles.dot, styles.eventDot]}>◆</Text>
                )}
                {deadlines > 0 && <Text style={[styles.dot, styles.deadlineDot]}>▲</Text>}
                {overlap && (
                  <Text style={[styles.dot, styles.overlapDot]}>!</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    )}

  </>);
}
