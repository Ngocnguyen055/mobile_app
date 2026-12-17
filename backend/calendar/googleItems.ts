import { Event, Task } from "../models.ts";
import { accessibleProjectIds } from "../projectAccess.ts";
import { googleCalendarZone } from "./googleClient.ts";

const calendarDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: googleCalendarZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timed = (date: Date) => ({ dateTime: date.toISOString() });
const reminders = { useDefault: false };

type EventTimes = { start: { date: string } | { dateTime: string }; end: { date: string } | { dateTime: string } };

export function eventTimes(start: Date, end: Date, allDay: boolean): EventTimes {
  if (!allDay) return { start: timed(start), end: timed(end) };
  const firstDay = calendarDay.format(start);
  const lastDay = calendarDay.format(end);
  return {
    start: { date: firstDay },
    end: { date: lastDay > firstDay ? lastDay : calendarDay.format(new Date(+start + 86_400_000)) },
  };
}

export function personalGoogleEvent(event: {
  title: string;
  note?: string;
  location?: string | null;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
}) {
  return {
    summary: event.title,
    description: event.note ?? "",
    ...eventTimes(event.startsAt, event.endsAt, event.allDay),
    reminders,
    location: event.location ?? "",
  };
}

export function assignedGoogleEvent(task: { title: string; startsAt?: Date | null; dueAt?: Date | null }) {
  if (!task.startsAt && !task.dueAt) return null;
  const startsAt = task.startsAt ?? new Date(+task.dueAt! - 15 * 60_000);
  const endsAt = task.dueAt && task.dueAt > startsAt
    ? task.dueAt
    : new Date(+startsAt + 30 * 60_000);
  return {
    summary: task.startsAt ? task.title : `Hạn: ${task.title}`,
    start: timed(startsAt),
    end: timed(endsAt),
    reminders,
  };
}

export async function getGoogleCalendarItems(userId: string) {
  const projectIds = await accessibleProjectIds(userId);
  const [events, tasks] = await Promise.all([
    Event.find({ project: null, createdBy: userId })
      .select("title note location startsAt endsAt allDay updatedAt").lean(),
    Task.find({ assignee: userId, project: { $in: projectIds } })
      .select("title startsAt dueAt").lean(),
  ]);
  const items = new Map<string, {
    payload: ReturnType<typeof personalGoogleEvent> | NonNullable<ReturnType<typeof assignedGoogleEvent>>;
    localEvent?: typeof events[number];
  }>();
  for (const event of events) items.set(`event:${event._id}`, { payload: personalGoogleEvent(event), localEvent: event });
  for (const task of tasks) {
    const item = assignedGoogleEvent(task);
    if (item) items.set(`task:${task._id}`, { payload: item });
  }
  return items;
}
