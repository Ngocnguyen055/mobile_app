import { uiCopy } from "../language.ts";
import { api, json } from "./client.ts";
import type { CalendarEvent } from "../../types/api.ts";
import type { EventDraft } from "../../types/index.ts";

const path = "/integrations/google-calendar";

export type GoogleCalendarStatus = {
  configured: boolean;
  connected: boolean;
  accountEmail?: string | null;
  primaryGranted: boolean;
  primaryWritable: boolean;
  tasksGranted: boolean;
  tasksIssue: string | null;
  requiresReconnect: boolean;
  syncing: boolean;
  pending: boolean;
  lastSyncedAt: string | null;
  issue: string | null;
};

export const getGoogleCalendar = () => api<GoogleCalendarStatus>(path);
export const startGoogleCalendarConnection = (writePrimary = false, readTasks = false) =>
  api<{ url: string }>(`${path}/connect`, json("POST", { writePrimary, readTasks }));
export const completeGoogleCalendarConnection = (ticket: string) =>
  api<GoogleCalendarStatus>(`${path}/complete`, json("POST", { ticket }));
export const requestGoogleCalendarSync = (foreground = false) =>
  api<GoogleCalendarStatus>(`${path}/sync`, json("POST", { foreground }));
export const disconnectGoogleCalendar = () => api<GoogleCalendarStatus>(path, json("DELETE"));

export function changeImportedGoogleEvent(id: string, revision: string | undefined, draft?: EventDraft) {
  if (!revision) throw new Error(uiCopy("Sự kiện Google này chỉ xem được trong DayMate."));
  const eventPath = `${path}/events/${encodeURIComponent(id)}`;
  if (!draft) return api<{ event: null }>(eventPath, json("DELETE", { revision }));
  const { title, startsAt, endsAt, allDay, location } = draft;
  return api<{ event: CalendarEvent | null }>(eventPath, json("PATCH", { title, startsAt, endsAt, allDay, location, revision }));
}
