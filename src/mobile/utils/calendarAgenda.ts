import type { CalendarEvent, Task } from "../types/api.ts";
import { calendarDayBounds, dateKey } from "./calendar.ts";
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

export type CalendarTaskOverlap = {
  first: Task;
  second: Task;
  start: number;
  end: number;
};

function timestamp(value?: string | null) {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/** Normalize once and keep the entries in start-time order for overlap detection. */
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

function activeTaskIntervals(entries: readonly CalendarTaskEntry[], day: Date) {
  const bounds = calendarDayBounds(day);
  return entries.flatMap(({ task, startsAt, dueAt }) => {
    const archived = typeof task.project !== "string" && task.project?.archived;
    if (archived || task.status === "done" || startsAt === null || dueAt === null) return [];
    const start = Math.max(bounds.start, startsAt);
    const end = Math.min(bounds.end, dueAt);
    return start < end ? [{ task, start, end }] : [];
  });
}

export function hasCalendarTaskOverlap(entries: readonly CalendarTaskEntry[], day: Date) {
  let previousEnd = -Infinity;
  for (const { start, end } of activeTaskIntervals(entries, day)) {
    if (start < previousEnd) return true;
    previousEnd = end;
  }
  return false;
}

export function calendarTaskOverlaps(entries: readonly CalendarTaskEntry[], day: Date): CalendarTaskOverlap[] {
  const intervals = activeTaskIntervals(entries, day);
  const overlaps: CalendarTaskOverlap[] = [];
  for (const [index, first] of intervals.entries()) {
    for (let next = index + 1; next < intervals.length; next += 1) {
      const second = intervals[next];
      if (second.start >= first.end) break;
      overlaps.push({
        first: first.task,
        second: second.task,
        start: second.start,
        end: Math.min(first.end, second.end),
      });
    }
  }
  return overlaps;
}
