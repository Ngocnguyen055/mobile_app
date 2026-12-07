import { createHash } from "node:crypto";
import { GoogleCalendarError, googleTasksRequest } from "./googleClient.ts";
import { googleDisplayWindow } from "./googleInbound.ts";
import { GoogleCalendarConnection, GoogleCalendarPreview, type CalendarConnection } from "./googleModels.ts";

type GoogleTask = { id: string; title?: string; due?: string; status?: string; webViewLink?: string };
type Page<T> = { items?: T[]; nextPageToken?: string };
const dayMs = 86_400_000;
const maxTasks = 2500;
const tasksRetryDelay = 5 * 60_000;

export function datedGoogleTask(listId: string, task: GoogleTask) {
  if (!task.id || !task.due || !/^\d{4}-\d{2}-\d{2}T/.test(task.due)) return null;
  // Google Tasks returns a date even when Google Calendar has a time for the item.
  const startsAt = new Date(`${task.due.slice(0, 10)}T00:00:00+07:00`);
  if (!Number.isFinite(+startsAt)) return null;
  const googleUrl = /^https:\/\/(?:tasks|calendar)\.google\.com(?:\/|$)/.test(task.webViewLink ?? "")
    ? task.webViewLink : undefined;
  const key = createHash("sha256").update(JSON.stringify([listId, task.id])).digest("base64url");
  return {
    _id: `google:task:${key}`, title: task.title?.trim().slice(0, 120) || "Nhiệm vụ Google",
    startsAt, endsAt: new Date(+startsAt + dayMs), allDay: true, googleUrl,
    googleTaskStatus: task.status === "completed" ? "completed" as const : "needsAction" as const,
  };
}

async function* googleTasksPages<T>(token: string, path: string, params: URLSearchParams, renewLease: () => Promise<void>) {
  do {
    await renewLease();
    const page = await googleTasksRequest<Page<T>>(token, `${path}?${params}`);
    yield page.items ?? [];
    if (!page.nextPageToken) return;
    params.set("pageToken", page.nextPageToken);
  } while (true);
}

export async function listDatedGoogleTasks(token: string, window: ReturnType<typeof googleDisplayWindow>, renewLease: () => Promise<void>) {
  const tasks = new Map<string, NonNullable<ReturnType<typeof datedGoogleTask>>>();
  const lists = googleTasksPages<{ id: string }>(token, "/users/@me/lists",
    new URLSearchParams({ maxResults: "1000", fields: "nextPageToken,items(id)" }), renewLease);
  for await (const page of lists) {
    for (const list of page) {
      const params = new URLSearchParams({
        maxResults: "100", showCompleted: "true", showHidden: "true",
        fields: "nextPageToken,items(id,title,due,status,webViewLink)",
        dueMin: new Date(+window.from - dayMs).toISOString(),
        dueMax: new Date(+window.to + dayMs).toISOString(),
      });
      for await (const items of googleTasksPages<GoogleTask>(token, `/lists/${encodeURIComponent(list.id)}/tasks`, params, renewLease)) {
        for (const item of items) {
          const task = datedGoogleTask(list.id, item);
          if (task && task.endsAt > window.from && task.startsAt < window.to) tasks.set(task._id, task);
          if (tasks.size >= maxTasks) return [...tasks.values()];
        }
      }
    }
  }
  return [...tasks.values()];
}

export async function syncGoogleTaskPreview(connection: CalendarConnection, token: string,
  window: ReturnType<typeof googleDisplayWindow>, renewLease: () => Promise<void>) {
  if (!connection.tasksGranted || (connection.tasksRetryAt && +connection.tasksRetryAt > Date.now())) return;
  const claim = { _id: connection._id, leaseId: connection.leaseId };
  try {
    const tasks = await listDatedGoogleTasks(token, window, renewLease);
    await renewLease();
    await GoogleCalendarPreview.updateOne({ connection: connection._id, subject: connection.subject }, { $set: { tasks } });
    if (connection.tasksIssue)
      await GoogleCalendarConnection.updateOne(claim, { $unset: { tasksIssue: 1, tasksRetryAt: 1 } });
  } catch (error) {
    const denied = error instanceof GoogleCalendarError && error.status === 403 &&
      ["insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT"].includes(error.reason);
    const disabled = error instanceof GoogleCalendarError &&
      ["accessNotConfigured", "SERVICE_DISABLED"].includes(error.reason);
    await GoogleCalendarConnection.updateOne(claim, { $set: {
      ...(denied && { tasksGranted: false }),
      tasksIssue: denied ? "Hãy cấp lại quyền xem Google Tasks."
        : disabled ? "Dự án Google Cloud chưa bật Google Tasks API."
          : "Chưa tải được Google Tasks. DayMate sẽ thử lại.",
      tasksRetryAt: new Date(Date.now() + tasksRetryDelay),
    } });
  }
}
