import { uiCopy } from "./language.ts";
import * as Notifications from "expo-notifications";
import type { CalendarEvent, Task } from "../types/api.ts";
import { db } from "./storage/database.ts";
export type ReminderOffset =
  604800000 | 86400000 | 3600000 | 1800000 | 300000 | 0;
export const REMINDER_CHANNEL_ID = "planner-reminders";
export const REMINDER_OFFSETS: readonly ReminderOffset[] = [
  604800000, 86400000, 3600000, 1800000, 300000, 0,
];
const reminderOffsets = new Set<number>(REMINDER_OFFSETS);
const EVENT_REMINDER_CONTENT_VERSION = 3;
const TASK_REMINDER_CONTENT_VERSION = 2;

const isArchived = (project: Task["project"] | CalendarEvent["project"]) =>
  typeof project === "object" && !!project?.archived;
function futureReminderOffsets(reference: number, offsets: readonly number[], now = Date.now()) {
  if (!Number.isFinite(reference) || reference <= now) return [];
  const future = offsets.filter((offset) => reference - offset > now);
  return !future.length && offsets.length ? [0] : future;
}

const notificationIds = (value?: string) => {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
};
const formatViDateTime = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));

export async function syncReminder(task: Pick<Task, "_id" | "title" | "status" | "dueAt" | "project">, offsets: ReminderOffset[]) {
  const conn = await db();
  const signature = JSON.stringify([
    task.title,
    task.status,
    task.dueAt,
    [...offsets].sort(),
    isArchived(task.project),
    TASK_REMINDER_CONTENT_VERSION,
  ]);
  const old = await conn.getFirstAsync<{
    notification_ids: string;
    signature: string | null;
  }>(
    "SELECT notification_ids,signature FROM reminders WHERE task_id=?",
    task._id,
  );
  if (old?.signature === signature) return;
  for (const id of notificationIds(old?.notification_ids))
    await Notifications.cancelScheduledNotificationAsync(id);
  const ids: string[] = [];
  if (task.status !== "done" && task.dueAt && !isArchived(task.project)) {
    const deadline = Date.parse(task.dueAt);
    for (const offset of futureReminderOffsets(deadline, offsets)) {
      const when = deadline - offset;
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: (offset === 0 ? uiCopy("Đến hạn: ") : uiCopy("Sắp đến hạn: ")) + task.title,
          body: uiCopy("Hạn chót ") + formatViDateTime(task.dueAt),
          data: { taskId: task._id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(when),
          channelId: REMINDER_CHANNEL_ID,
        },
      });
      ids.push(id);
    }
  }
  await conn.runAsync(
    "INSERT OR REPLACE INTO reminders(task_id,notification_ids,signature) VALUES(?,?,?)",
    task._id,
    JSON.stringify(ids),
    signature,
  );
}
export async function cancelReminder(taskId: string) {
  await syncReminder(
    {
      _id: taskId,
      title: "",
      status: "done",
      project: "",
    },
    [],
  );
}
export async function reconcileReminders(
  tasks: Task[],
  userId: string,
  offsets: ReminderOffset[],
) {
  const conn = await db();
  const known = await conn.getAllAsync<{ task_id: string }>(
    "SELECT task_id FROM reminders",
  );
  const ids = new Set(tasks.map((t) => t._id));
  for (const row of known)
    if (!ids.has(row.task_id)) await cancelReminder(row.task_id);
  for (const task of tasks) {
    const assignee =
      typeof task.assignee === "string" ? task.assignee : task.assignee?._id;
    if (assignee === userId && task.status !== "done" && task.dueAt && !isArchived(task.project)) await syncReminder(task, offsets);
    else await cancelReminder(task._id);
  }
}

export async function syncEventReminder(event: CalendarEvent) {
  if (event.source === "google" || isArchived(event.project)) {
    await cancelEventReminder(event._id);
    return;
  }
  const deadline = event.kind === "project_deadline";
  const conn = await db();
  const offsets = [...new Set(event.reminderOffsets || [])]
    .filter((offset): offset is ReminderOffset => reminderOffsets.has(offset))
    .sort((a, b) => b - a);
  const signature = JSON.stringify([
    event.title,
    event.startsAt,
    event.endsAt,
    event.note,
    event.allDay,
    event.kind,
    offsets,
    EVENT_REMINDER_CONTENT_VERSION,
  ]);
  const old = await conn.getFirstAsync<{
    notification_ids: string;
    signature: string;
  }>(
    "SELECT notification_ids,signature FROM event_reminders WHERE event_id=?",
    event._id,
  );
  if (old?.signature === signature) return;

  for (const id of notificationIds(old?.notification_ids)) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }

  const ids: string[] = [];
  const startsAt = new Date(event.startsAt).getTime();
  for (const offset of futureReminderOffsets(startsAt, offsets)) {
    const when = startsAt - offset;
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title:
          deadline ? (offset === 0 ? uiCopy("Deadline dự án: ") : uiCopy("Sắp đến hạn dự án: ")) + event.title
            : offset === 0 ? event.title : uiCopy("Sắp diễn ra: {0}", event.title),
        body: deadline ? uiCopy("Hạn chót ") + formatViDateTime(event.startsAt)
          : event.allDay
            ? uiCopy("Sự kiện ngày {0}", formatViDateTime(event.startsAt).slice(0, 10))
            : uiCopy("Bắt đầu lúc {0}", formatViDateTime(event.startsAt)),
        data: { eventId: event._id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(when),
        channelId: REMINDER_CHANNEL_ID,
      },
    });
    ids.push(id);
  }
  await conn.runAsync(
    "INSERT OR REPLACE INTO event_reminders(event_id,notification_ids,signature) VALUES(?,?,?)",
    event._id,
    JSON.stringify(ids),
    signature,
  );
}

export async function cancelEventReminder(eventId: string) {
  const conn = await db();
  const old = await conn.getFirstAsync<{ notification_ids: string }>(
    "SELECT notification_ids FROM event_reminders WHERE event_id=?",
    eventId,
  );
  for (const id of notificationIds(old?.notification_ids)) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }
  await conn.runAsync("DELETE FROM event_reminders WHERE event_id=?", eventId);
}

export async function reconcileEventReminders(events: CalendarEvent[]) {
  const conn = await db();
  const known = await conn.getAllAsync<{ event_id: string }>(
    "SELECT event_id FROM event_reminders",
  );
  const localEvents = events.filter((event) => event.source !== "google" && !isArchived(event.project));
  const currentIds = new Set(localEvents.map((event) => event._id));
  for (const row of known) {
    if (!currentIds.has(row.event_id)) await cancelEventReminder(row.event_id);
  }
  for (const event of localEvents) await syncEventReminder(event);
}

export async function clearAllReminders() {
  const conn = await db();
  const taskRows = await conn.getAllAsync<{ notification_ids: string }>(
    "SELECT notification_ids FROM reminders",
  );
  const eventRows = await conn.getAllAsync<{ notification_ids: string }>(
    "SELECT notification_ids FROM event_reminders",
  );
  for (const row of [...taskRows, ...eventRows]) {
    for (const id of notificationIds(row.notification_ids))
      await Notifications.cancelScheduledNotificationAsync(id);
  }
  await conn.execAsync("DELETE FROM reminders; DELETE FROM event_reminders;");
}
