import mongoose from "mongoose";
import { queueGoogleCalendarSync } from "./googleModels.ts";
import { Event } from "../models.ts";
import { readCalendarFeed } from "./readFeed.ts";
import { readAssistantLevel } from "../projects/assistantAccess.ts";
import {
  HttpError,
  accessibleProjectIds,
  lockWritableProject,
  withWritableProject,
} from "../projectAccess.ts";

import type { Express } from "express";
import { ownProject } from "../http/projectContext.ts";
import { check, objectId } from "../http/validation.ts";
import {
  calendarQuery,
  eventInput,
  eventPatchInput,
  standaloneEventInput,
  standaloneEventPatchInput,
} from "./schemas.ts";
const idOf = (value: unknown) => String(value || "");
const eventForUser = async (
  eventId: string,
  userId: string,
  session: mongoose.ClientSession,
) => {
  if (!objectId.safeParse(eventId).success) return null;
  const projectIds = await accessibleProjectIds(userId, session);
  return Event.findOne({
    _id: eventId,
    $or: [
      { project: null, createdBy: userId },
      { project: { $in: projectIds } },
    ],
  }).session(session);
};

function eventEnd(
  projectId: string | null | undefined,
  kind: string | null | undefined,
  allDay: boolean,
  start: string | Date,
  end: string | Date,
) {
  const startsAt = new Date(start);
  if (kind === "project_deadline") {
    if (!projectId) throw new HttpError(400, "Mốc deadline phải thuộc một dự án.");
    if (allDay) throw new HttpError(400, "Mốc deadline cần có giờ cụ thể.");
    return new Date(+startsAt + 1);
  }
  const endsAt = new Date(end);
  if (+endsAt <= +startsAt) throw new HttpError(400, "end must be after start");
  return endsAt;
}

export function installCalendarRoutes(app: Express, googleEnabled = false) {
  app.get("/calendar", async (req, res) => {
    const range = check(calendarQuery, req.query);
    const from = range.from ? new Date(range.from) : undefined;
    const to = range.to ? new Date(range.to) : undefined;
    return res.json(await readCalendarFeed(req.userId!, from, to, googleEnabled));
  });
  app.post("/events", async (req, res) => {
    return res.status(201).json(await createEvent(req.userId!, req.body, googleEnabled));
  });
  app.patch("/events/:eventId", async (req, res) => {
    return res.json(await editEvent(req.userId!, String(req.params.eventId), req.body, googleEnabled));
  });
  app.delete("/events/:eventId", async (req, res) => {
    return res.json(await removeEvent(req.userId!, String(req.params.eventId), googleEnabled));
  });
  app.get("/projects/:projectId/events", async (req, res) => {
    const project = await ownProject(req, res);
    if (project)
      res.json(await Event.find({ project: project.id }).sort({ startsAt: 1 }));
  });
  app.post("/projects/:projectId/events", async (req, res) => {
    const data = check(eventInput, req.body);
    const event = await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        const endsAt = eventEnd(access.project.id, data.kind, data.allDay, data.startsAt, data.endsAt);
        const [created] = await Event.create(
          [{ ...data, endsAt, project: access.project.id, createdBy: req.userId }],
          { session },
        );
        return created;
      },
      "manageTasks",
    );
    return res.status(201).json(event);
  });
  app.patch("/projects/:projectId/events/:eventId", async (req, res) => {
    const data = check(eventPatchInput, req.body);
    const event = await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        const current = await Event.findOne({
          _id: req.params.eventId,
          project: access.project.id,
        }).session(session);
        if (!current) throw new HttpError(404, "event not found");
        const endsAt = eventEnd(
          access.project.id, data.kind ?? current.kind, data.allDay ?? current.allDay,
          data.startsAt ?? current.startsAt, data.endsAt ?? current.endsAt,
        );
        current.set({ ...data, endsAt });
        await current.save({ session });
        return current;
      },
      "manageTasks",
    );
    return res.json(event);
  });
  app.delete("/projects/:projectId/events/:eventId", async (req, res) => {
    await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        await Event.deleteOne(
          { _id: req.params.eventId, project: access.project.id },
          { session },
        );
      },
      "deleteEvents",
    );
    return res.json({ ok: true });
  });

}

async function schedulePersonalSync(user: string, googleEnabled: boolean) {
  if (!googleEnabled) return;
  try {
    await queueGoogleCalendarSync(user);
  } catch {
    console.warn("[google-calendar] could not queue event change; periodic sync will retry");
  }
}

export async function createEvent(userId: string, body: unknown, googleEnabled: boolean) {
  const { projectId, ...data } = check(standaloneEventInput, body);
  if (data.requestId && await readAssistantLevel(userId) !== "confirm")
    throw new HttpError(403, "Quyền xác nhận bản nháp của trợ lý đã tắt.");
  const endsAt = eventEnd(projectId, data.kind, data.allDay, data.startsAt, data.endsAt);
  const create = async () => projectId
    ? await withWritableProject(
      projectId,
      userId,
      async (access, session) => {
        const [created] = await Event.create(
          [{ ...data, endsAt, project: access.project.id, createdBy: userId }],
          { session },
        );
        return created;
      },
      "manageTasks",
    )
    : await Event.create({ ...data, endsAt, project: null, createdBy: userId });
  const event = await create().catch(async (cause: unknown) => {
    if (!data.requestId || !cause || typeof cause !== "object" || Reflect.get(cause, "code") !== 11000) throw cause;
    const prior = await Event.findOne({ createdBy: userId, requestId: data.requestId });
    if (!prior || idOf(prior.project) !== (projectId || "") || prior.title !== data.title ||
        +prior.startsAt !== Date.parse(data.startsAt) || +prior.endsAt !== +endsAt ||
        prior.kind !== data.kind || prior.note !== data.note || prior.allDay !== data.allDay ||
        (prior.location ?? "") !== (data.location ?? "") || String(prior.reminderOffsets) !== String(data.reminderOffsets))
      throw new HttpError(409, "Yêu cầu này đã được dùng cho một sự kiện khác.");
    return prior;
  });
  if (!projectId) await schedulePersonalSync(userId, googleEnabled);
  event.$session(null);
  await event.populate("project", "name archived");
  return event;
}

export async function editEvent(userId: string, eventId: string, body: unknown, googleEnabled: boolean, expected?: { title: string; project: string; updatedAt: Date }) {
  const { projectId, ...data } = check(standaloneEventPatchInput, body);
  const { event, affectsPersonalCalendar } = await mongoose.connection.transaction(async (session) => {
    const current = await eventForUser(
      eventId,
      userId,
      session,
    );
    if (!current) throw new HttpError(404, "event not found");
    if (expected && (current.title !== expected.title || idOf(current.project) !== expected.project ||
        +current.updatedAt !== +expected.updatedAt)) throw new HttpError(409, "Event changed. Please reload.");
    const sourceId = idOf(current.project);
    const targetId = projectId === undefined ? sourceId : projectId || "";
    if (sourceId !== targetId && idOf(current.createdBy) !== userId)
      throw new HttpError(403, "only event creator can move event");
    // Check both the source and destination; an employee cannot move personal data into a project.
    for (const scope of [
      ...new Set([sourceId, targetId].filter(Boolean)),
    ].sort())
      await lockWritableProject(scope, userId, session, "manageTasks");
    const endsAt = eventEnd(
      targetId, data.kind ?? current.kind, data.allDay ?? current.allDay,
      data.startsAt ?? current.startsAt, data.endsAt ?? current.endsAt,
    );
    current.set({ ...data, endsAt, project: targetId || null });
    await current.save({ session });
    return { event: current, affectsPersonalCalendar: !sourceId || !targetId };
  });
  if (affectsPersonalCalendar) await schedulePersonalSync(userId, googleEnabled);
  event.$session(null);
  await event.populate("project", "name archived");
  return event;
}

export async function removeEvent(userId: string, eventId: string, googleEnabled: boolean, expected?: { title: string; project: string; updatedAt: Date }) {
  const isPersonal = await mongoose.connection.transaction(async (session) => {
    const event = await eventForUser(
      eventId,
      userId,
      session,
    );
    if (!event) throw new HttpError(404, "event not found");
    if (expected && (event.title !== expected.title || idOf(event.project) !== expected.project ||
        +event.updatedAt !== +expected.updatedAt)) throw new HttpError(409, "Event changed. Please reload.");
    if (event.project)
      await lockWritableProject(
        idOf(event.project),
        userId,
        session,
        "deleteEvents",
      );
    await event.deleteOne({ session });
    return !event.project;
  });
  if (isPersonal) await schedulePersonalSync(userId, googleEnabled);
  return { ok: true };
}
