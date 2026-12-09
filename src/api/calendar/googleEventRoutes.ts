import { randomUUID } from "node:crypto";
import type { Express, Request } from "express";
import { z } from "zod";
import { check } from "../http/validation.ts";
import { HttpError } from "../projectAccess.ts";
import { googleCalendarRequest, googleStatus, refreshAccess, seal, unseal, type GoogleCalendarConfig } from "./googleClient.ts";
import { calendarPath, googleDisplayWindow, toCalendarPreview, type ProviderEvent } from "./googleInbound.ts";
import { eventTimes } from "./googleItems.ts";
import { availableGoogleLease, GoogleCalendarConnection, GoogleCalendarPreview, googleLeaseDuration } from "./googleModels.ts";
import { eventCreateFields } from "./schemas.ts";

const path = "/integrations/google-calendar/events/:id";
const previewId = z.string().regex(/^google:(?:primary|daymate):[A-Za-z0-9_-]{1,1024}$/);
const revisionInput = z.string().regex(/^"[\x21\x23-\x7E]{1,200}"$/);
const { title, startsAt, endsAt, allDay, location } = eventCreateFields;
const changeInput = z.object({ title, startsAt, endsAt, allDay, location, revision: revisionInput }).strict()
  .refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), "end must be after start");

async function changeGoogleEvent(config: GoogleCalendarConfig | undefined, req: Request, revision: string, change?: z.infer<typeof changeInput>) {
  if (!config) throw new HttpError(503, "Máy chủ chưa cấu hình Google Calendar.");
  const id = check(previewId, req.params.id);
  const [, rawSource, eventId] = id.split(":");
  const source = rawSource === "primary" ? "primary" : "daymate";
  const now = new Date();
  const query = { user: req.userId!, refreshToken: { $exists: true }, requiresReconnect: false };
  const leaseId = randomUUID();
  const connection = await GoogleCalendarConnection.findOneAndUpdate(
    { ...query, ...availableGoogleLease(now) },
    { $set: { leaseId, leaseUntil: new Date(+now + googleLeaseDuration) } },
    { new: true },
  );
  if (!connection) {
    if (await GoogleCalendarConnection.exists(query))
      throw new HttpError(409, "Lịch Google đang đồng bộ. Hãy thử lưu lại sau ít giây.");
    throw new HttpError(403, "Hãy kết nối lại Google Calendar.");
  }

  const claim = { _id: connection._id, leaseId };
  let recheck = false;
  try {
    const calendarId = source === "primary" ? "primary" : connection.calendarId;
    if (!calendarId || !connection.subject || (source === "primary" && (!connection.primaryGranted || !connection.primaryWritable)))
      throw new HttpError(403, "Hãy cấp quyền chỉnh sửa lịch Google trong Cài đặt.");
    const scope = { connection: connection._id, subject: connection.subject, "events._id": id };
    const preview = await GoogleCalendarPreview.findOne(scope, { "events.$": 1 }).lean();
    const entry = preview?.events[0];
    if (!entry) throw new HttpError(404, "Sự kiện Google này không còn trong lịch DayMate.");
    if (!entry.googleRevision) throw new HttpError(403, "Sự kiện Google này chỉ xem được trong DayMate.");
    if (entry.googleRevision !== revision) throw new HttpError(409, "Sự kiện đã thay đổi. Hãy mở lại từ Lịch trước khi lưu.");

    recheck = true;
    const purpose = `refresh:${connection.user}`;
    const tokens = await refreshAccess(config, unseal(config, connection.refreshToken!, purpose));
    if (tokens.refresh_token)
      await GoogleCalendarConnection.updateOne(claim, { $set: { refreshToken: seal(config, tokens.refresh_token, purpose) } });
    const resource = `${calendarPath(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`;
    const payload = change && {
      summary: change.title,
      ...(change.location !== undefined && { location: change.location }),
      ...eventTimes(new Date(change.startsAt), new Date(change.endsAt), change.allDay),
    };
    const updated = await googleCalendarRequest<ProviderEvent | undefined>(
      tokens.access_token, change ? "PATCH" : "DELETE", resource, payload, revision,
    );
    const { from, to } = googleDisplayWindow();
    const row = updated && toCalendarPreview(updated, source);
    const previewRow = row && row.endsAt > from && row.startsAt < to ? row : null;
    await GoogleCalendarPreview.updateOne(scope, previewRow
      ? { $set: { "events.$": previewRow } }
      : { $pull: { events: { _id: id } } }).catch(() => {
      // The write to Google succeeded. The next sync will refresh the preview.
    });
    return previewRow && { ...previewRow, source: "google" as const, note: "", reminderOffsets: [] };
  } catch (error) {
    if (googleStatus(error, 412)) throw new HttpError(409, "Sự kiện vừa được sửa trên Google. Hãy tải lại lịch trước khi thử lại.");
    if (googleStatus(error, 404, 410)) throw new HttpError(404, "Sự kiện này không còn trên Google Calendar.");
    if (googleStatus(error, 401, 403)) throw new HttpError(403, "Google không cho phép thay đổi sự kiện này. Hãy kiểm tra quyền kết nối.");
    throw error;
  } finally {
    await GoogleCalendarConnection.updateOne(claim, {
      ...(recheck && { $min: { nextSyncAt: new Date() } }),
      $unset: { leaseId: 1, leaseUntil: 1 },
    }).catch(() => { console.warn("[google-calendar] could not release event write lease"); });
  }
}

export function installGoogleEventRoutes(app: Express, config?: GoogleCalendarConfig) {
  app.patch(path, async (req, res) => {
    const change = check(changeInput, req.body);
    const event = await changeGoogleEvent(config, req, change.revision, change);
    res.json({ event });
  });
  app.delete(path, async (req, res) => {
    const { revision } = check(z.object({ revision: revisionInput }).strict(), req.body);
    await changeGoogleEvent(config, req, revision);
    res.json({ event: null });
  });
}
