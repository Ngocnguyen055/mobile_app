import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { check } from "../http/validation.ts";
import { HttpError } from "../projectAccess.ts";
import {
  exchangeCode,
  googleAuthorizationUrl,
  googleCallbackPath,
  GoogleCalendarError,
  googleReturnUrl,
  hashSecret,
  randomSecret,
  seal,
  unseal,
  type GoogleCalendarConfig,
} from "./googleClient.ts";
import {
  availableGoogleLease,
  googleLeaseDuration,
  GoogleCalendarConnection,
  GoogleCalendarEventLink,
  GoogleCalendarPreview,
  queueGoogleCalendarSync,
  type CalendarConnection,
} from "./googleModels.ts";

const integrationPath = "/integrations/google-calendar";
const secretFormat = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const authorizationDuration = 10 * 60_000;

function integrationStatus(configured: boolean, connection?: CalendarConnection | null) {
  const now = new Date();
  return {
    configured,
    connected: !!connection?.refreshToken,
    accountEmail: connection?.refreshToken ? connection.accountEmail ?? null : null,
    primaryGranted: !!connection?.refreshToken && !!connection.primaryGranted,
    primaryWritable: !!connection?.refreshToken && !!connection.primaryGranted && !!connection.primaryWritable,
    tasksGranted: !!connection?.refreshToken && !!connection.tasksGranted,
    tasksIssue: connection?.tasksIssue ?? null,
    requiresReconnect: !!connection?.requiresReconnect,
    syncing: !!connection?.leaseUntil && connection.leaseUntil > now,
    pending: !!connection?.nextSyncAt && connection.nextSyncAt <= now && !connection.requiresReconnect,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    issue: connection?.lastSyncIssue ?? null,
  };
}

export async function readGoogleCalendarStatus(configured: boolean, userId: string) {
  const connection = configured ? await GoogleCalendarConnection.findOne({ user: userId }) : null;
  return integrationStatus(configured, connection);
}

function callbackPage(ticket?: string) {
  const message = ticket
    ? "Quay lại DayMate để hoàn tất kết nối Google Calendar."
    : "Kết nối chưa hoàn tất. Bạn có thể mở ứng dụng để thử lại.";
  const link = ticket ? `${googleReturnUrl}?ticket=${ticket}` : googleReturnUrl;
  return `<!doctype html>
<html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DayMate</title>
<main style="font:1rem system-ui;max-width:34rem;margin:10vh auto;padding:1.5rem">
<h1>DayMate</h1><p>${message}</p>
<a href="${link}">Quay lại DayMate</a>
</main></html>`;
}

// Google returns through the browser. The app must redeem the ticket with its own JWT.
export function installGoogleCalendarCallback(app: Express, config?: GoogleCalendarConfig) {
  app.get(googleCallbackPath, async (req, res) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    });
    const state = secretFormat.safeParse(req.query.state);
    const code = z.string().min(1).max(4096).safeParse(req.query.code);
    if (!config || !state.success) return res.status(400).type("html").send(callbackPage());
    const challenge = {
      "authorization.stateHash": hashSecret(state.data),
      "authorization.expiresAt": { $gt: new Date() },
    };
    if (req.query.error || !code.success) {
      await GoogleCalendarConnection.updateOne(challenge, { $unset: { authorization: 1 } });
      return res.status(400).type("html").send(callbackPage());
    }
    const connection = await GoogleCalendarConnection.findOne(challenge).select("user");
    if (!connection) return res.status(400).type("html").send(callbackPage());
    const ticket = randomSecret();
    const result = await GoogleCalendarConnection.updateOne(
      { _id: connection._id, ...challenge },
      {
        $set: {
          "authorization.code": seal(config, code.data, `code:${connection.user}`),
          "authorization.ticketHash": hashSecret(ticket),
        },
        $unset: { "authorization.stateHash": 1 },
      },
    );
    return result.modifiedCount
      ? res.type("html").send(callbackPage(ticket))
      : res.status(400).type("html").send(callbackPage());
  });
}

export function installGoogleCalendarRoutes(app: Express, config?: GoogleCalendarConfig) {
  app.get(integrationPath, async (req, res) => {
    res.set("Cache-Control", "no-store").json(await readGoogleCalendarStatus(!!config, req.userId!));
  });

  app.post(`${integrationPath}/connect`, async (req, res) => {
    if (!config) throw new HttpError(503, "Máy chủ chưa cấu hình Google Calendar.");
    const { writePrimary, readTasks } = check(z.object({
      writePrimary: z.boolean().default(false), readTasks: z.boolean().default(false),
    }).strict(), req.body ?? {});
    const user = req.userId!;
    const now = new Date();
    const state = randomSecret();
    const verifier = randomSecret();
    await GoogleCalendarConnection.updateOne({ user }, { $setOnInsert: { user } }, { upsert: true });
    const result = await GoogleCalendarConnection.updateOne(
      {
        user,
        ...availableGoogleLease(now),
        $nor: [{ refreshToken: { $exists: true }, accountEmail: { $type: "string" }, requiresReconnect: false,
          ...(writePrimary ? { primaryWritable: true } : { primaryGranted: true }),
          ...(readTasks && { tasksGranted: true }) }],
      },
      {
        $set: {
          authorization: {
            stateHash: hashSecret(state),
            verifier,
            expiresAt: new Date(+now + authorizationDuration),
          },
        },
      },
    );
    if (!result.matchedCount)
      throw new HttpError(409, "Google Calendar đã kết nối hoặc đang xử lý.");
    res.set("Cache-Control", "no-store").json({ url: googleAuthorizationUrl(config, state, verifier, writePrimary, readTasks) });
  });

  app.post(`${integrationPath}/complete`, async (req, res) => {
    if (!config) throw new HttpError(503, "Máy chủ chưa cấu hình Google Calendar.");
    const { ticket } = check(z.object({ ticket: secretFormat }).strict(), req.body);
    const user = req.userId!;
    const now = new Date();
    const leaseId = randomUUID();
    const connection = await GoogleCalendarConnection.findOneAndUpdate(
      {
        user,
        "authorization.ticketHash": hashSecret(ticket),
        "authorization.expiresAt": { $gt: now },
        ...availableGoogleLease(now),
      },
      {
        $set: { leaseId, leaseUntil: new Date(+now + googleLeaseDuration) },
        $unset: { authorization: 1 },
      },
    );
    if (!connection)
      throw new HttpError(400, "Liên kết đã hết hạn hoặc đã dùng. Hãy bắt đầu kết nối lại.");
    const claim = { _id: connection._id, leaseId };
    let updated: CalendarConnection | null;
    try {
      if (!connection.authorization?.code)
        throw new HttpError(400, "Liên kết đã hết hạn hoặc đã dùng. Hãy bắt đầu kết nối lại.");
      const code = unseal(config, connection.authorization.code, `code:${user}`);
      const { subject, accountEmail, refreshToken, primaryGranted, primaryWritable, tasksGranted } = await exchangeCode(config, code, connection.authorization.verifier);
      const sameAccount = subject === connection.subject;
      updated = await GoogleCalendarConnection.findOneAndUpdate(
        claim,
        {
          $set: {
            subject,
            accountEmail,
            refreshToken: seal(config, refreshToken, `refresh:${user}`),
            primaryGranted,
            primaryWritable,
            tasksGranted,
            requiresReconnect: false,
            nextSyncAt: new Date(),
          },
          $unset: {
            leaseId: 1,
            leaseUntil: 1,
            lastSyncIssue: 1,
            tasksIssue: 1,
            tasksRetryAt: 1,
            creatingCalendar: 1,
            ...(!sameAccount && { calendarId: 1, lastSyncedAt: 1 }),
          },
        },
        { new: true },
      ).orFail();
      if (!sameAccount && connection.calendarId)
        await GoogleCalendarEventLink.deleteMany({ connection: connection._id, calendarId: connection.calendarId });
      if (!sameAccount) await GoogleCalendarPreview.deleteOne({ connection: connection._id, subject: connection.subject });
    } catch (error) {
      if (error instanceof GoogleCalendarError)
        throw new HttpError(400, "Google chưa cấp quyền đồng bộ. Hãy kết nối lại và chấp nhận quyền lịch.");
      throw error;
    } finally {
      await GoogleCalendarConnection.updateOne(claim, { $unset: { leaseId: 1, leaseUntil: 1 } });
    }
    res.json(integrationStatus(true, updated));
  });

  app.post(`${integrationPath}/sync`, async (req, res) => {
    const { foreground } = check(z.object({ foreground: z.boolean().default(false) }).strict(), req.body ?? {});
    if (foreground) {
      const user = req.userId!;
      const connection = config && (await queueGoogleCalendarSync(user, new Date(), true)
        ?? await GoogleCalendarConnection.findOne({ user }));
      res.json(integrationStatus(!!config, connection));
      return;
    }
    if (!config) throw new HttpError(503, "Máy chủ chưa cấu hình Google Calendar.");
    const connection = await queueGoogleCalendarSync(req.userId!);
    if (!connection) throw new HttpError(409, "Hãy kết nối Google Calendar trước.");
    res.status(202).json(integrationStatus(true, connection));
  });

  app.delete(integrationPath, async (req, res) => {
    if (!config) throw new HttpError(503, "Máy chủ chưa cấu hình Google Calendar.");
    const user = req.userId;
    const connection = await GoogleCalendarConnection.findOneAndUpdate(
      { user, ...availableGoogleLease(new Date()) },
      {
        $set: { requiresReconnect: false, primaryGranted: false, primaryWritable: false, tasksGranted: false },
        $unset: { refreshToken: 1, accountEmail: 1, nextSyncAt: 1, authorization: 1, lastSyncIssue: 1, tasksIssue: 1, tasksRetryAt: 1 },
      },
      { new: true },
    );
    if (!connection && await GoogleCalendarConnection.exists({ user }))
      throw new HttpError(409, "Đang đồng bộ. Hãy ngắt kết nối sau khi hoàn tất.");
    if (connection) await GoogleCalendarPreview.deleteOne({ connection: connection._id });
    res.json(integrationStatus(true, connection));
  });
}
