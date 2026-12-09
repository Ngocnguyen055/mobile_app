import { createHash, randomUUID } from "node:crypto";
import type { Types } from "mongoose";
import { Event } from "../models.ts";
import {
  googleCalendarRequest,
  googleCalendarZone,
  GoogleCalendarError,
  googleStatus,
  refreshAccess,
  seal,
  unseal,
  type GoogleCalendarConfig,
} from "./googleClient.ts";
import { calendarPath, googleDisplayWindow, listGoogleEvents, parseGoogleEvent, toCalendarPreview, type ProviderEvent } from "./googleInbound.ts";
import { getGoogleCalendarItems, personalGoogleEvent } from "./googleItems.ts";
import { syncGoogleTaskPreview } from "./googleTasks.ts";
import {
  availableGoogleLease,
  googleLeaseDuration,
  GoogleCalendarConnection,
  GoogleCalendarEventLink,
  GoogleCalendarPreview,
  type CalendarConnection,
} from "./googleModels.ts";

const syncInterval = 2 * 60_000;
const issueRetryInterval = 5 * 60_000;
const writesPerSync = 25;
const newEventId = () => randomUUID().replaceAll("-", "");
const eventMissing = (error: unknown) => googleStatus(error, 404, 410);
// Preserve signatures from before location was stored when an event has no location.
const eventSignature = (payload: object) => createHash("sha256")
  .update(JSON.stringify(payload, (key, value: unknown) => key === "location" && value === "" ? undefined : value))
  .digest("hex");

class UnconfirmedCalendarCreation extends Error {}

async function getOrCreateCalendar(connection: CalendarConnection, accessToken: string) {
  if (connection.calendarId) {
    try {
      const path = calendarPath(connection.calendarId);
      const existing = await googleCalendarRequest<{ summary?: string }>(accessToken, "GET", path);
      if (existing.summary === "Student Planner")
        await googleCalendarRequest(accessToken, "PATCH", path, { summary: "DayMate" });
      return connection.calendarId;
    } catch (error) {
      if (!eventMissing(error)) throw error;
    }
  }
  if (connection.creatingCalendar) throw new UnconfirmedCalendarCreation();
  const claim = { _id: connection._id, leaseId: connection.leaseId };
  await GoogleCalendarConnection.updateOne(claim, { $set: { creatingCalendar: true } }).orFail();
  let newCalendarId: string;
  try {
    const calendar = await googleCalendarRequest<{ id: string }>(accessToken, "POST", "/calendars", {
      summary: "DayMate",
      timeZone: googleCalendarZone,
    });
    if (!calendar.id) throw new UnconfirmedCalendarCreation();
    newCalendarId = calendar.id;
    await GoogleCalendarConnection.updateOne(
      claim,
      { $set: { calendarId: newCalendarId }, $unset: { creatingCalendar: 1 } },
    ).orFail();
  } catch (error) {
    // Calendar creation has no caller-supplied ID. Retry automatically only after a clear rejection.
    if (error instanceof GoogleCalendarError && error.status >= 400 && error.status < 500) {
      await GoogleCalendarConnection.updateOne(claim, { $unset: { creatingCalendar: 1 } });
      throw error;
    }
    throw new UnconfirmedCalendarCreation();
  }
  if (connection.calendarId) {
    await GoogleCalendarEventLink.deleteMany({ connection: connection._id, calendarId: connection.calendarId });
  }
  return newCalendarId;
}

// Keep the ID before contacting Google so a lost response can be retried.
export async function writeGoogleEvent(
  request: (method: string, suffix: string, body?: object) => Promise<unknown>,
  id: string,
  item: object,
  exists: boolean,
) {
  const path = `/${id}`;
  if (!exists) {
    try {
      await request("POST", "", { ...item, id });
      return;
    } catch (error) {
      if (!googleStatus(error, 409)) throw error;
    }
  }
  const updated = await request("PATCH", path, item);
  if ((updated as { status?: string } | undefined)?.status === "cancelled")
    throw new GoogleCalendarError(410);
}

async function syncEvents(connection: CalendarConnection, accessToken: string, calendarId: string) {
  const scope = { connection: connection._id, calendarId };
  const items = await getGoogleCalendarItems(String(connection.user));
  const entries = await GoogleCalendarEventLink.find(scope);
  const links = new Map(entries.map((entry) => [entry.source, entry]));
  const eventsPath = `${calendarPath(calendarId)}/events`;
  const request = (method: string, path: string, item?: object) =>
    googleCalendarRequest(accessToken, method, `${eventsPath}${path}`, item);
  let leaseUntil = connection.leaseUntil!.getTime();
  let writes = 0;

  const renewLease = async () => {
    if (leaseUntil - Date.now() > 30_000) return;
    const now = new Date();
    leaseUntil = +now + googleLeaseDuration;
    await GoogleCalendarConnection.findOneAndUpdate(
      { _id: connection._id, leaseId: connection.leaseId, leaseUntil: { $gt: now } },
      { $set: { leaseUntil: new Date(leaseUntil) } },
    ).orFail();
  };

  const window = googleDisplayWindow();
  const managed = await listGoogleEvents(accessToken, calendarId, window, renewLease);
  const remoteById = new Map(managed.map((event) => [event.id, event]));
  const linkedIds = new Set(entries.map((entry) => entry.googleId));

  const observeGoogleEvent = async (entry: typeof entries[number], item: { startsAt: Date; endsAt: Date }) => {
    let remote = remoteById.get(entry.googleId);
    if (!remote) {
      if (item.endsAt <= window.from || item.startsAt >= window.to) return;
      await renewLease();
      try {
        remote = await googleCalendarRequest<ProviderEvent>(accessToken, "GET",
          `${eventsPath}/${entry.googleId}`,
        );
      } catch (error) {
        if (!eventMissing(error)) throw error;
        // Validate the calendar itself before interpreting a missing event as a deletion.
        await googleCalendarRequest(accessToken, "GET", calendarPath(calendarId));
        remote = { id: entry.googleId, status: "cancelled" };
      }
    }
    return remote;
  };

  const applyGoogleChanges = async (
    item: { _id: Types.ObjectId; startsAt: Date; endsAt: Date; updatedAt?: Date },
    entry: typeof entries[number],
    remote: ProviderEvent,
  ) => {
    const remoteEvent = parseGoogleEvent(remote);
    const signature = remoteEvent && eventSignature(personalGoogleEvent(remoteEvent));
    if (signature === entry.signature || (!remoteEvent && remote.status !== "cancelled")) return;
    if (++writes > writesPerSync) return;
    await renewLease();
    // Concurrent changes in DayMate stay pending for upload in the next pass.
    const current = {
      _id: item._id,
      project: null,
      createdBy: connection.user,
      updatedAt: item.updatedAt ?? { $exists: false },
    };
    if (!remoteEvent) {
      const deleted = await Event.deleteOne(current);
      if (deleted.deletedCount) await entry.deleteOne();
    } else {
      const updated = await Event.updateOne(current, { $set: remoteEvent });
      if (updated.matchedCount) {
        entry.signature = signature!;
        await entry.save();
      }
    }
  };

  for (const entry of entries) {
    if (items.has(entry.source)) continue;
    if (++writes > writesPerSync) return false;
    await renewLease();
    try {
      await request("DELETE", `/${entry.googleId}`);
    } catch (error) {
      if (!eventMissing(error)) throw error;
    }
    await entry.deleteOne();
  }

  for (const [source, item] of items) {
    const signature = eventSignature(item.payload);
    let entry = links.get(source);
    let remote: ProviderEvent | undefined;
    if (entry?.signature === signature) {
      const scheduled = item.localEvent ?? parseGoogleEvent({ id: entry.googleId, ...item.payload });
      if (!scheduled) continue;
      remote = await observeGoogleEvent(entry, scheduled);
      if (!remote) continue;
      if (item.localEvent) {
        await applyGoogleChanges(item.localEvent, entry, remote);
        if (writes > writesPerSync) return false;
        continue;
      }
      const copy = parseGoogleEvent(remote);
      if (copy && remote.summary === item.payload.summary && +copy.startsAt === +scheduled.startsAt &&
          +copy.endsAt === +scheduled.endsAt) continue;
    }
    if (++writes > writesPerSync) return false;
    await renewLease();
    entry ??= await GoogleCalendarEventLink.create({ ...scope, source, googleId: newEventId() });
    if (remote?.status === "cancelled") {
      entry.googleId = newEventId();
      entry.signature = undefined;
      await entry.save();
    }
    try {
      await writeGoogleEvent(request, entry.googleId, item.payload, !!entry.signature);
    } catch (error) {
      if (!entry.signature || !eventMissing(error)) throw error;
      await googleCalendarRequest(accessToken, "GET", calendarPath(calendarId));
      entry.googleId = newEventId();
      entry.signature = undefined;
      await entry.save();
      await writeGoogleEvent(request, entry.googleId, item.payload, false);
    }
    entry.signature = signature;
    await entry.save();
  }
  let primary: ProviderEvent[] = [];
  if (connection.primaryGranted) {
    try {
      primary = await listGoogleEvents(accessToken, "primary", window, renewLease);
    } catch (error) {
      if (!(error instanceof GoogleCalendarError && error.status === 403 && error.reason === "insufficientPermissions"))
        throw error;
      await GoogleCalendarConnection.updateOne(
        { _id: connection._id, leaseId: connection.leaseId },
        { $set: { primaryGranted: false, primaryWritable: false } },
      );
    }
  }
  await renewLease();
  const events = [
    ...primary.map((event) => toCalendarPreview(event, "primary")),
    ...managed.filter((event) => !linkedIds.has(event.id)).map((event) => toCalendarPreview(event, "daymate")),
  ].filter((event) => event !== null);
  await GoogleCalendarPreview.updateOne(
    { connection: connection._id },
    { $set: { subject: connection.subject, events } },
    { upsert: true, runValidators: true },
  );
  await syncGoogleTaskPreview(connection, accessToken, window, renewLease);
  return true;
}

export async function runNextGoogleCalendarSync(config: GoogleCalendarConfig) {
  const now = new Date();
  const leaseId = randomUUID();
  const leaseUntil = new Date(+now + googleLeaseDuration);
  const connection = await GoogleCalendarConnection.findOneAndUpdate(
    {
      refreshToken: { $exists: true },
      requiresReconnect: false,
      nextSyncAt: { $lte: now },
      ...availableGoogleLease(now),
    },
    // Reserve the following automatic pass before reading events. Edits can bring it forward during this pass.
    { $set: { leaseId, leaseUntil, nextSyncAt: new Date(+now + syncInterval) } },
    { sort: { nextSyncAt: 1 }, new: true },
  );
  if (!connection) return;
  const claim = { _id: connection._id, leaseId };
  try {
    const purpose = `refresh:${connection.user}`;
    const refreshToken = unseal(config, connection.refreshToken!, purpose);
    const tokens = await refreshAccess(config, refreshToken);
    if (tokens.refresh_token)
      await GoogleCalendarConnection.updateOne(claim, {
        $set: { refreshToken: seal(config, tokens.refresh_token, purpose) },
      });
    const calendarId = await getOrCreateCalendar(connection, tokens.access_token);
    const done = await syncEvents(connection, tokens.access_token, calendarId);
    await GoogleCalendarConnection.updateOne(claim, {
      ...(done ? { $set: { lastSyncedAt: new Date() } } : { $min: { nextSyncAt: new Date() } }),
      $unset: { lastSyncIssue: 1 },
    });
  } catch (error) {
    const reconnect = error instanceof UnconfirmedCalendarCreation || googleStatus(error, 401) ||
      (error instanceof GoogleCalendarError && error.reason === "invalid_grant");
    await GoogleCalendarConnection.updateOne(claim, {
      $set: {
        requiresReconnect: reconnect,
        nextSyncAt: new Date(Date.now() + issueRetryInterval),
        lastSyncIssue: error instanceof UnconfirmedCalendarCreation
          ? "Chưa xác nhận được lịch đã tạo. Hãy kiểm tra trong Google Calendar rồi kết nối lại."
          : reconnect
            ? "Google đã hết quyền truy cập. Hãy kết nối lại."
            : "Chưa thể đồng bộ với Google Calendar. Máy chủ sẽ thử lại.",
      },
    });
    if (!(error instanceof GoogleCalendarError || error instanceof UnconfirmedCalendarCreation))
      console.error("[google-calendar] synchronization failed:", error instanceof Error ? error.name : "unknown");
  } finally {
    await GoogleCalendarConnection.updateOne(claim, { $unset: { leaseId: 1, leaseUntil: 1 } });
  }
}

export function startGoogleCalendarSync(config?: GoogleCalendarConfig) {
  if (!config) return () => {};
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runNextGoogleCalendarSync(config);
    } catch {
      console.error("[google-calendar] could not run synchronization");
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), 5_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
