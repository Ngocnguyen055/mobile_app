import { uiCopy } from "../services/language.ts";
import type { CalendarEvent, Task } from "../types/api.ts";
import { calendarDayBounds, dateKey, formatViDate, formatViDateTime, formatViTime, sameDay } from "./calendar.ts";

export function calendarEventTimeLabel(event: CalendarEvent) {
  if (event.googleTaskStatus) return uiCopy("Hạn {0}", formatViDate(event.startsAt));
  if (event.kind === "project_deadline") return uiCopy("Hạn chót {0}", formatViDateTime(event.startsAt));
  if (event.allDay) return uiCopy("Cả ngày");
  const format = sameDay(event.startsAt, event.endsAt) ? formatViTime : formatViDateTime;
  return `${format(event.startsAt)}–${format(event.endsAt)}`;
}
export function occursOn(event: CalendarEvent, day: Date) {
  const starts = dateKey(new Date(event.startsAt));
  const exclusiveEnd = Math.max(
    new Date(event.endsAt).getTime() - 1,
    new Date(event.startsAt).getTime(),
  );
  const ends = dateKey(new Date(exclusiveEnd));
  const key = dateKey(day);
  return starts <= key && key <= ends;
}

export function occursBetween(event: CalendarEvent, startKey: string, endKey: string) {
  const starts = dateKey(new Date(event.startsAt));
  const exclusiveEnd = Math.max(
    new Date(event.endsAt).getTime() - 1,
    new Date(event.startsAt).getTime(),
  );
  const ends = dateKey(new Date(exclusiveEnd));
  return starts <= endKey && ends >= startKey;
}

export type CalendarTaskEntry = {
  task: Task;
  startsAt: number | null;
  dueAt: number | null;
  startDay: string;
  endDay: string;
};

type CalendarOverlapItem = { type: "task"; value: Task } | { type: "event"; value: CalendarEvent };
type CalendarOverlap = {
  first: CalendarOverlapItem;
  second: CalendarOverlapItem;
  start: number;
  end: number;
};

function timestamp(value?: string | null) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

export function calendarTaskEntries(tasks: readonly Task[]): CalendarTaskEntry[] {
  return tasks.flatMap((task) => {
    const startsAt = timestamp(task.startsAt);
    const dueAt = timestamp(task.dueAt);
    const last = dueAt ?? startsAt;
    if (last === null) return [];
    const first = Math.min(startsAt ?? last, last);
    return [{ task, startsAt, dueAt, startDay: dateKey(first), endDay: dateKey(last) }];
  }).sort((left, right) => {
    const leftStart = left.startsAt ?? left.dueAt ?? 0;
    const rightStart = right.startsAt ?? right.dueAt ?? 0;
    return leftStart - rightStart || left.task._id.localeCompare(right.task._id);
  });
}

export function taskOccursBetween(entry: CalendarTaskEntry, firstDay: string, lastDay = firstDay) {
  return entry.startDay <= lastDay && entry.endDay >= firstDay;
}

export function calendarAgenda(
  tasks: readonly CalendarTaskEntry[],
  events: readonly CalendarEvent[],
  day: Date,
) {
  const key = dateKey(day);
  const { start } = calendarDayBounds(day);
  return [
    ...tasks.filter((item) => taskOccursBetween(item, key)).map((task) => ({
      type: "task" as const, task, id: task.task._id,
      time: Math.max(start, task.startsAt ?? task.dueAt ?? start),
    })),
    ...events.filter((event) => occursOn(event, day)).map((event) => ({
      type: "event" as const, event, id: event._id,
      time: event.allDay ? -Infinity : Math.max(start, Date.parse(event.startsAt)),
    })),
  ].sort((a, b) => a.time - b.time || a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
}

function calendarIntervals(tasks: readonly CalendarTaskEntry[], events: readonly CalendarEvent[], day: Date) {
  const bounds = calendarDayBounds(day);
  const intervals: { item: CalendarOverlapItem; start: number; end: number }[] = [];
  const add = (item: CalendarOverlapItem, startsAt: number | null, endsAt: number | null) => {
    const { project } = item.value;
    if ((typeof project !== "string" && project?.archived) || startsAt === null || endsAt === null) return;
    const start = Math.max(bounds.start, startsAt);
    const end = Math.min(bounds.end, endsAt);
    if (start < end) intervals.push({ item, start, end });
  };
  for (const { task, startsAt, dueAt } of tasks) {
    if (task.status !== "done") add({ type: "task", value: task }, startsAt, dueAt);
  }
  for (const event of events) {
    if (event.allDay || event.kind === "project_deadline" || event.googleTaskStatus) continue;
    add({ type: "event", value: event }, timestamp(event.startsAt), timestamp(event.endsAt));
  }
  return intervals.sort((a, b) => a.start - b.start);
}

export function hasCalendarOverlap(tasks: readonly CalendarTaskEntry[], events: readonly CalendarEvent[], day: Date) {
  let previousEnd = -Infinity;
  for (const { start, end } of calendarIntervals(tasks, events, day)) {
    if (start < previousEnd) return true;
    previousEnd = end;
  }
  return false;
}

export function calendarOverlaps(tasks: readonly CalendarTaskEntry[], events: readonly CalendarEvent[], day: Date): CalendarOverlap[] {
  const intervals = calendarIntervals(tasks, events, day);
  const overlaps: CalendarOverlap[] = [];
  for (const [index, first] of intervals.entries()) {
    for (let next = index + 1; next < intervals.length; next += 1) {
      const second = intervals[next];
      if (second.start >= first.end) break;
      overlaps.push({
        first: first.item,
        second: second.item,
        start: second.start,
        end: Math.min(first.end, second.end),
      });
    }
  }
  return overlaps;
}

export type CalendarAgendaItem = ReturnType<typeof calendarAgenda>[number];
export type AgendaSlot = { kind: "allDay" | "start" | "due" | "continues"; at: number | null };

/**
 * What the time column of an agenda row shows for the given day: the start time,
 * a deadline ("Hạn 14:00"), an all-day marker or a continuation from an earlier day.
 * Presentation only; ordering still comes from calendarAgenda.
 */
export function agendaSlot(item: CalendarAgendaItem, day: Date): AgendaSlot {
  const { start, end } = calendarDayBounds(day);
  const inDay = (value: number | null): value is number => value !== null && value >= start && value < end;
  if (item.type === "task") {
    const { startsAt, dueAt } = item.task;
    if (inDay(startsAt)) return { kind: "start", at: startsAt };
    if (inDay(dueAt)) return { kind: "due", at: dueAt };
    return { kind: "continues", at: null };
  }
  const { event } = item;
  if (event.allDay || event.googleTaskStatus) return { kind: "allDay", at: null };
  const startsAt = timestamp(event.startsAt);
  if (event.kind === "project_deadline") return inDay(startsAt) ? { kind: "due", at: startsAt } : { kind: "allDay", at: null };
  if (inDay(startsAt)) return { kind: "start", at: startsAt };
  return { kind: "continues", at: null };
}

/** Index before which the "now" line belongs, or -1 when the day is not today. */
export function agendaNowIndex(items: readonly CalendarAgendaItem[], day: Date, now = Date.now()) {
  const { start, end } = calendarDayBounds(day);
  if (now < start || now >= end) return -1;
  const index = items.findIndex((item) => item.time > now);
  return index === -1 ? items.length : index;
}
