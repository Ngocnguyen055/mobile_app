import { createHash } from "node:crypto";
import type { AddressInfo } from "node:net";
import express from "express";
import { Types } from "mongoose";
import { afterEach, expect, it, vi } from "vitest";
import { Event } from "../backend/models.ts";
import {
  googleAuthorizationUrl,
  exchangeCode,
  GoogleCalendarError,
  googleTasksReadScope,
  hashSecret,
  primaryCalendarScope,
  primaryCalendarWriteScope,
  readGoogleCalendarConfig,
  seal,
  unseal,
} from "../backend/calendar/googleClient.ts";
import * as googleItems from "../backend/calendar/googleItems.ts";
import { assignedGoogleEvent, personalGoogleEvent } from "../backend/calendar/googleItems.ts";
import { parseGoogleEvent, toCalendarPreview } from "../backend/calendar/googleInbound.ts";
import { runNextGoogleCalendarSync, writeGoogleEvent } from "../backend/calendar/googleSync.ts";
import { GoogleCalendarConnection, GoogleCalendarEventLink, GoogleCalendarPreview, queueGoogleCalendarSync } from "../backend/calendar/googleModels.ts";
import { installGoogleEventRoutes } from "../backend/calendar/googleEventRoutes.ts";
import { errorHandler } from "../backend/http/errorHandler.ts";
import { datedGoogleTask, listDatedGoogleTasks, syncGoogleTaskPreview } from "../backend/calendar/googleTasks.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("requests offline calendar consent with PKCE and binds encrypted credentials to the user", () => {
  const config = readGoogleCalendarConfig({
    GOOGLE_CALENDAR_CLIENT_ID: "test-client",
    GOOGLE_CALENDAR_CLIENT_SECRET: "test-secret",
    GOOGLE_CALENDAR_REDIRECT_URI: "http://localhost:4000/integrations/google-calendar/callback",
    GOOGLE_CALENDAR_TOKEN_KEY: Buffer.alloc(32, 1).toString("base64"),
  })!;
  const authorization = new URL(googleAuthorizationUrl(config, "state", "verifier"));
  expect(authorization.hostname).toBe("accounts.google.com");
  expect(authorization.searchParams.get("access_type")).toBe("offline");
  expect(authorization.searchParams.get("state")).toBe("state");
  expect(authorization.searchParams.get("code_challenge")).toBe(hashSecret("verifier"));
  expect(authorization.searchParams.get("scope")?.split(" ")).toEqual([
    "openid", "email", "https://www.googleapis.com/auth/calendar.app.created", primaryCalendarScope,
  ]);
  expect(authorization.searchParams.has("client_secret")).toBe(false);
  const writable = new URL(googleAuthorizationUrl(config, "state", "verifier", true));
  expect(writable.searchParams.get("scope")?.split(" ")).toEqual([
    "openid", "email", "https://www.googleapis.com/auth/calendar.app.created", primaryCalendarWriteScope,
  ]);
  const withTasks = new URL(googleAuthorizationUrl(config, "state", "verifier", true, true));
  expect(withTasks.searchParams.get("scope")?.split(" ")).toEqual([
    "openid", "email", "https://www.googleapis.com/auth/calendar.app.created", primaryCalendarWriteScope, googleTasksReadScope,
  ]);

  const encrypted = seal(config, "refresh-token", "refresh:user-1");
  expect(unseal(config, encrypted, "refresh:user-1")).toBe("refresh-token");
  expect(() => unseal(config, encrypted, "refresh:user-2")).toThrow();
});

it.each([true, false, undefined])("uses the Google subject for identity and only displays verified email (%s)", async verified => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({
    access_token: "access", refresh_token: "refresh", scope: "openid email https://www.googleapis.com/auth/calendar.app.created",
  })).mockResolvedValueOnce(Response.json({ sub: "subject", email: "nam@example.org", email_verified: verified })));
  const config = readGoogleCalendarConfig({ GOOGLE_CALENDAR_CLIENT_ID: "test-client", GOOGLE_CALENDAR_CLIENT_SECRET: "test-secret",
    GOOGLE_CALENDAR_REDIRECT_URI: "http://localhost:4000/integrations/google-calendar/callback",
    GOOGLE_CALENDAR_TOKEN_KEY: Buffer.alloc(32, 1).toString("base64") })!;
  expect(await exchangeCode(config, "code", "verifier")).toMatchObject({
    subject: "subject", accountEmail: verified ? "nam@example.org" : null,
  });
});

it("imports dated Google Tasks from paginated lists without applying a timezone shift to the due date", async () => {
  const provider = vi.fn(async (url: string) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/users/@me/lists")) return Response.json({ items: [{ id: "list/with/slash" }, { id: "other" }] });
    if (pathname.endsWith("/lists/other/tasks")) return Response.json({ items: [{ id: "task1", due: "2026-12-07T00:00:00.000Z" }] });
    if (searchParams.has("pageToken")) return Response.json({ items: [{ id: "undated", title: "Do not display in the calendar" }] });
    return Response.json({ nextPageToken: "next", items: [{ id: "task1", title: "Nộp bài", due: "2026-12-06T20:01:00.000Z",
      status: "completed", webViewLink: "https://tasks.google.com/task/1" }] });
  });
  vi.stubGlobal("fetch", provider);
  const result = await listDatedGoogleTasks("token", { from: new Date("2026-12-05"), to: new Date("2026-12-09") }, async () => {});
  expect(result).toHaveLength(2);
  expect(result[0]).toMatchObject({ title: "Nộp bài", allDay: true, googleTaskStatus: "completed",
    startsAt: new Date("2026-12-05T17:00:00Z"), endsAt: new Date("2026-12-06T17:00:00Z"),
    googleUrl: "https://tasks.google.com/task/1" });
  expect(result[0]._id).not.toBe(result[1]._id);
  expect(provider.mock.calls[1][0]).toContain("/lists/list%2Fwith%2Fslash/tasks");
  expect(datedGoogleTask("list", { id: "undated" })).toBeNull();
});

it("preserves the cached events and backs off a failed Google Tasks API request", async () => {
  const connection = new GoogleCalendarConnection({ subject: "subject", tasksGranted: true, leaseId: "lease" });
  const preview = vi.spyOn(GoogleCalendarPreview, "updateOne");
  const update = vi.spyOn(GoogleCalendarConnection, "updateOne").mockResolvedValue({} as never);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { errors: [{ reason: "accessNotConfigured" }] } }, { status: 403 })));
  await syncGoogleTaskPreview(connection, "token", { from: new Date(), to: new Date() }, async () => {});
  expect(preview).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledWith({ _id: connection._id, leaseId: "lease" }, {
    $set: { tasksIssue: "Dự án Google Cloud chưa bật Google Tasks API.", tasksRetryAt: expect.any(Date) },
  });
});

it("allows edits only for Google events the connected user organizes and whose version is known", () => {
  const event = { id: "owned_01", summary: "Lịch", etag: '"v1"',
    start: { date: "2026-12-05" }, end: { date: "2026-12-06" }, organizer: { self: true } };
  expect(toCalendarPreview(event, "primary")?.googleRevision).toBe(event.etag);
  expect(toCalendarPreview({ ...event, organizer: { self: false } }, "primary")?.googleRevision).toBeUndefined();
  expect(toCalendarPreview({ ...event, locked: true }, "primary")?.googleRevision).toBeUndefined();
});

it("applies conditional Google edits and deletions only with the proper OAuth permission", async () => {
  const config = { clientId: "client", clientSecret: "secret", redirectUri: "http://localhost/callback", tokenKey: Buffer.alloc(32, 2) };
  const user = new Types.ObjectId();
  const connection = {
    _id: new Types.ObjectId(), user, subject: "sub", primaryGranted: true, primaryWritable: false,
    refreshToken: seal(config, "token", `refresh:${user}`),
  };
  const previewId = "google:primary:event_1";
  const revision = '"v1"';
  vi.spyOn(GoogleCalendarConnection, "findOneAndUpdate").mockResolvedValue(connection);
  vi.spyOn(GoogleCalendarConnection, "updateOne").mockResolvedValue({} as never);
  vi.spyOn(GoogleCalendarPreview, "findOne").mockReturnValue({ lean: async () => ({ events: [{ _id: previewId, googleRevision: revision }] }) } as never);
  const update = vi.spyOn(GoogleCalendarPreview, "updateOne").mockResolvedValue({} as never);
  const liveFetch = globalThis.fetch;
  const startsAt = new Date(Date.now() + 3_600_000).toISOString();
  const endsAt = new Date(Date.now() + 7_200_000).toISOString();
  let stale = false;
  const provider = vi.fn(async (url: string, init: RequestInit) => {
    if (new URL(url).pathname === "/token") return Response.json({ access_token: "fake-access" });
    if (stale) return new Response(null, { status: 412 });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return Response.json({ id: "event_1", etag: '"v2"', organizer: { self: true }, ...JSON.parse(String(init.body)) });
  });
  vi.stubGlobal("fetch", provider);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.userId = String(user); next(); });
  installGoogleEventRoutes(app, config);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/integrations/google-calendar/events/${encodeURIComponent(previewId)}`;
    const change = { title: "Đổi ở DayMate", startsAt, endsAt, allDay: false, revision };
    const write = (method: "PATCH" | "DELETE", body: typeof change & { location?: string } = change) => liveFetch(address, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    expect((await write("PATCH")).status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
    connection.primaryWritable = true;
    expect((await write("PATCH", { ...change, revision: '"old"' })).status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
    const saved = await write("PATCH");
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ event: { _id: previewId, source: "google", googleRevision: '"v2"' } });
    const [remoteUrl, request] = provider.mock.calls[1];
    expect(new URL(remoteUrl).pathname).toBe("/calendar/v3/calendars/primary/events/event_1");
    expect(new Headers(request.headers).get("If-Match")).toBe(revision);
    expect(JSON.parse(String(request.body))).toEqual({ summary: change.title, start: { dateTime: startsAt }, end: { dateTime: endsAt } });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ "events._id": previewId }), {
      $set: { "events.$": expect.objectContaining({ title: change.title, googleRevision: '"v2"' }) },
    });
    const withLocation = await write("PATCH", { ...change, location: "  Phòng B204  " });
    expect(withLocation.status).toBe(200);
    expect(await withLocation.json()).toMatchObject({ event: { location: "Phòng B204" } });
    expect(JSON.parse(String(provider.mock.calls.at(-1)?.[1].body))).toMatchObject({ location: "Phòng B204" });
    stale = true;
    expect((await write("PATCH")).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(2);
    stale = false;
    const deletion = await liveFetch(address, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision }) });
    expect(deletion.status).toBe(200);
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ "events._id": previewId }), { $pull: { events: { _id: previewId } } });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

it("keeps the Vietnamese date and exclusive end for an all-day event", () => {
  expect(personalGoogleEvent({
    title: "Lịch ôn tập",
    location: "Phòng A101",
    startsAt: new Date("2026-12-03T17:00:00Z"),
    endsAt: new Date("2026-12-04T17:00:00Z"),
    allDay: true,
  })).toMatchObject({
    start: { date: "2026-12-04" },
    end: { date: "2026-12-05" },
    reminders: { useDefault: false },
    location: "Phòng A101",
  });
  expect(assignedGoogleEvent({ title: "Ôn tập", dueAt: new Date("2026-12-04T10:00:00Z") }))
    .toMatchObject({
      summary: "Hạn: Ôn tập",
      start: { dateTime: "2026-12-04T09:45:00.000Z" },
      end: { dateTime: "2026-12-04T10:00:00.000Z" },
    });
  expect(assignedGoogleEvent({ title: "Chưa lên lịch" })).toBeNull();
});

it("updates the same Google event after a create succeeded but its response was lost", async () => {
  const request = vi.fn()
    .mockRejectedValueOnce(new GoogleCalendarError(409))
    .mockResolvedValueOnce({});
  const item = { summary: "Updated meeting" };
  await writeGoogleEvent(request, "fixedid123", item, false);
  expect(request.mock.calls).toEqual([
    ["POST", "", { ...item, id: "fixedid123" }],
    ["PATCH", "/fixedid123", item],
  ]);
});

it("reads Google all-day dates with an exclusive end and ignores cancelled occurrences", () => {
  const incoming = {
    id: "g123",
    summary: "Lịch học Google",
    start: { date: "2026-12-05" },
    end: { date: "2026-12-06" },
    htmlLink: "https://calendar.google.com/calendar/event?eid=g123",
  };
  expect(parseGoogleEvent(incoming)).toMatchObject({
    title: "Lịch học Google",
    startsAt: new Date("2026-12-04T17:00:00Z"),
    endsAt: new Date("2026-12-05T17:00:00Z"),
    allDay: true,
  });
  expect(toCalendarPreview(incoming, "primary")).toMatchObject({ _id: "google:primary:g123", googleUrl: incoming.htmlLink });
  expect(toCalendarPreview({ ...incoming, status: "cancelled" }, "primary")).toBeNull();
  expect(toCalendarPreview({ ...incoming, htmlLink: "https://calendar.google.com.evil.example/event" }, "primary")?.googleUrl).toBeUndefined();
});

it("advances the queued pass for a connected user without changing the current lease", async () => {
  const now = new Date();
  const query = vi.spyOn(GoogleCalendarConnection, "findOneAndUpdate").mockResolvedValue(null);
  await queueGoogleCalendarSync(String(new Types.ObjectId()), now);
  expect(query).toHaveBeenCalledWith(
    { user: expect.any(String), refreshToken: { $exists: true }, requiresReconnect: false },
    { $min: { nextSyncAt: now } },
    { new: true },
  );
  await queueGoogleCalendarSync(String(new Types.ObjectId()), now, true);
  expect(query).toHaveBeenLastCalledWith(
    { user: expect.any(String), refreshToken: { $exists: true }, requiresReconnect: false, lastSyncIssue: { $exists: false } },
    { $min: { nextSyncAt: now } },
    { new: true },
  );
});

it("imports primary calendar events and updates a linked personal event during a background pass", async () => {
  const config = {
    clientId: "client", clientSecret: "secret", redirectUri: "http://localhost:4000/integrations/google-calendar/callback",
    tokenKey: Buffer.alloc(32, 3),
  };
  const user = new Types.ObjectId();
  const connection = {
    _id: new Types.ObjectId(), user, subject: "google-subject", calendarId: "managed",
    refreshToken: seal(config, "refresh-token", `refresh:${user}`), primaryGranted: true,
    leaseId: "active-lease", leaseUntil: new Date(Date.now() + 90_000),
  };
  const startsAt = new Date(Date.now() + 3_600_000);
  const endsAt = new Date(+startsAt + 3_600_000);
  const localEvent = { _id: new Types.ObjectId(), title: "Lịch ban đầu", startsAt, endsAt, allDay: false, updatedAt: new Date() };
  const payload = personalGoogleEvent(localEvent);
  const entry = {
    source: `event:${localEvent._id}`,
    googleId: "existing-event",
    signature: createHash("sha256").update(JSON.stringify(payload, (key, value: unknown) => key === "location" ? undefined : value)).digest("hex"),
    save: vi.fn().mockResolvedValue(undefined),
  };
  const changed = {
    ...payload, id: entry.googleId, summary: "Đổi giờ từ Google", location: "Hội trường A",
    start: { dateTime: new Date(+startsAt + 60_000).toISOString() },
  };
  const imported = { ...payload, id: "new-on-google", summary: "Sự kiện mới trên Google", location: "Thư viện" };
  const claim = vi.spyOn(GoogleCalendarConnection, "findOneAndUpdate").mockResolvedValue(connection);
  const finish = vi.spyOn(GoogleCalendarConnection, "updateOne").mockResolvedValue({} as never);
  vi.spyOn(googleItems, "getGoogleCalendarItems").mockResolvedValue(new Map([
    [entry.source, { payload, localEvent }],
  ]) as Awaited<ReturnType<typeof googleItems.getGoogleCalendarItems>>);
  vi.spyOn(GoogleCalendarEventLink, "find").mockResolvedValue([entry]);
  const updateEvent = vi.spyOn(Event, "updateOne").mockResolvedValue({ matchedCount: 1 } as never);
  const savePreview = vi.spyOn(GoogleCalendarPreview, "updateOne").mockResolvedValue({} as never);
  const fetch = vi.fn(async (url: string) => {
    const path = new URL(url).pathname;
    if (path === "/token") return Response.json({ access_token: "test-google-token" });
    if (path.endsWith("/calendars/managed")) return Response.json({ summary: "DayMate" });
    if (path.endsWith("/calendars/managed/events")) return Response.json({ items: [changed] });
    if (path.endsWith("/calendars/primary/events")) return Response.json({ items: [imported] });
    throw new Error(`Unexpected Google path: ${path}`);
  });
  vi.stubGlobal("fetch", fetch);

  await runNextGoogleCalendarSync(config);

  expect(claim).toHaveBeenCalledWith(expect.any(Object), {
    $set: { leaseId: expect.any(String), leaseUntil: expect.any(Date), nextSyncAt: expect.any(Date) },
  }, expect.any(Object));
  expect(updateEvent).toHaveBeenCalledWith(
    { _id: localEvent._id, project: null, createdBy: user, updatedAt: localEvent.updatedAt },
    { $set: expect.objectContaining({ title: changed.summary, location: changed.location, startsAt: new Date(changed.start.dateTime) }) },
  );
  expect(entry.save).toHaveBeenCalledOnce();
  expect(savePreview).toHaveBeenCalledWith(
    { connection: connection._id },
    { $set: { subject: connection.subject, events: [expect.objectContaining({ _id: "google:primary:new-on-google", title: imported.summary, location: imported.location })] } },
    { upsert: true, runValidators: true },
  );
  expect(finish).toHaveBeenCalledWith(
    { _id: connection._id, leaseId: expect.any(String) },
    { $set: { lastSyncedAt: expect.any(Date) }, $unset: { lastSyncIssue: 1 } },
  );
  expect(fetch.mock.calls).toHaveLength(4);
});
