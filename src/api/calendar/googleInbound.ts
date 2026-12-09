import { googleCalendarRequest } from "./googleClient.ts";
import { GoogleCalendarConnection, GoogleCalendarPreview } from "./googleModels.ts";

type CalendarTime = { date?: string; dateTime?: string };
export type ProviderEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: CalendarTime;
  end?: CalendarTime;
  htmlLink?: string;
  etag?: string;
  locked?: boolean;
  eventType?: string;
  organizer?: { self?: boolean };
};

const day = 86_400_000;
export const calendarPath = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}`;

export function googleDisplayWindow(now = Date.now()) {
  return { from: new Date(now - 90 * day), to: new Date(now + 365 * day) };
}

export function parseGoogleEvent(event: ProviderEvent) {
  if (event.status === "cancelled") return null;
  const allDay = !!event.start?.date && !!event.end?.date;
  const start = allDay ? `${event.start!.date}T00:00:00+07:00` : event.start?.dateTime;
  const end = allDay ? `${event.end!.date}T00:00:00+07:00` : event.end?.dateTime;
  if (!start || !end) return null;
  const startsAt = new Date(start);
  const endsAt = new Date(end);
  if (!(+endsAt > +startsAt)) return null;
  return {
    title: event.summary?.trim().slice(0, 120) || "Sự kiện Google",
    note: event.description?.slice(0, 2000) || "",
    location: event.location?.trim().slice(0, 250) || "",
    startsAt,
    endsAt,
    allDay,
  };
}

export async function listGoogleEvents(
  accessToken: string,
  calendarId: string,
  window: ReturnType<typeof googleDisplayWindow>,
  renewLease: () => Promise<void>,
) {
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    fields: "nextPageToken,items(id,status,summary,description,location,start,end,htmlLink,etag,locked,eventType,organizer(self))",
    maxResults: "500",
    timeMin: window.from.toISOString(),
    timeMax: window.to.toISOString(),
  });
  const results: ProviderEvent[] = [];
  let pageToken: string | undefined;
  do {
    await renewLease();
    if (pageToken) params.set("pageToken", pageToken);
    const page = await googleCalendarRequest<{ items?: ProviderEvent[]; nextPageToken?: string }>(
      accessToken, "GET", `${calendarPath(calendarId)}/events?${params}`,
    );
    results.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken && results.length < 2500);
  return results.slice(0, 2500);
}

export function toCalendarPreview(event: ProviderEvent, source: "primary" | "daymate") {
  const parsed = parseGoogleEvent(event);
  if (!parsed || !event.id) return null;
  const { title, location, startsAt, endsAt, allDay } = parsed;
  const googleUrl = /^https:\/\/(?:www\.google\.com\/calendar\/|calendar\.google\.com\/)/.test(event.htmlLink ?? "")
    ? event.htmlLink
    : undefined;
  const editable = !event.locked && (!event.eventType || event.eventType === "default") && event.organizer?.self;
  return { _id: `google:${source}:${event.id}`, title, location, startsAt, endsAt, allDay, googleUrl,
    ...(editable && event.etag && { googleRevision: event.etag }) };
}

export async function googlePreviewForUser(userId: string, from?: Date, to?: Date) {
  const connection = await GoogleCalendarConnection
    .findOne({ user: userId, refreshToken: { $exists: true }, requiresReconnect: false })
    .select("subject primaryGranted primaryWritable tasksGranted").lean();
  if (!connection?.subject) return [];
  const preview = await GoogleCalendarPreview.findOne({
    connection: connection._id,
    subject: connection.subject,
  }).lean();
  const rows = [...(preview?.events ?? []), ...(connection.tasksGranted ? preview?.tasks ?? [] : [])];
  return rows
    .filter((event) =>
      (connection.primaryGranted || !event._id.startsWith("google:primary:")) &&
      (!from || event.endsAt > from) && (!to || event.startsAt < to),
    )
    .map((event) => ({ ...event, source: "google" as const, note: "", reminderOffsets: [],
      googleRevision: connection.primaryWritable || !event._id.startsWith("google:primary:")
        ? event.googleRevision : undefined }));
}
