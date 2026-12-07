import mongoose from "mongoose";
import { googlePreviewForUser } from "./googleInbound.ts";
import { queueGoogleCalendarSync } from "./googleModels.ts";
import { Event, Task } from "../models.ts";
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
  const schedulePersonalSync = async (user: string) => {
    if (!googleEnabled) return;
    try {
      await queueGoogleCalendarSync(user);
    } catch {
      console.warn("[google-calendar] could not queue event change; periodic sync will retry");
    }
  };

  app.get("/calendar", async (req, res) => {
    const range = check(calendarQuery, req.query);
    const projectIds = await accessibleProjectIds(req.userId!);
    const from = range.from ? new Date(range.from) : undefined;
    const to = range.to ? new Date(range.to) : undefined;
    const pointRange = { $ne: null, ...(from && { $gte: from }), ...(to && { $lt: to }) };
    const taskTimes = [
      { dueAt: pointRange },
      { dueAt: null, startsAt: pointRange },
      // Also include tasks still in progress at the end of the requested range.
      ...(to ? [{ startsAt: { $ne: null, $lt: to }, dueAt: { $gte: to } }] : []),
    ];
    const time = {
      ...(from && { endsAt: { $gt: from } }),
      ...(to && { startsAt: { $lt: to } }),
    };
    const eventAccess: Record<string, unknown>[] = [
      { project: null, createdBy: req.userId },
    ];
    if (projectIds.length) eventAccess.push({ project: { $in: projectIds } });
    const [tasks, events, imported] = await Promise.all([
      Task.find({ project: { $in: projectIds }, assignee: req.userId, $or: taskTimes })
        .sort({ dueAt: 1 })
        .populate("project", "name archived")
        .populate("assignee", "name email")
        .select("-__v"),
      Event.find({ $and: [{ $or: eventAccess }, time] })
        .sort({ startsAt: 1 })
        .populate("project", "name archived")
        .select("-__v"),
      googleEnabled ? googlePreviewForUser(req.userId!, from, to) : [],
    ]);
    return res.json({ tasks, events: [...events, ...imported].sort((a, b) => +a.startsAt - +b.startsAt) });
  });
  app.post("/events", async (req, res) => {
    const { projectId, ...data } = check(standaloneEventInput, req.body);
    const endsAt = eventEnd(projectId, data.kind, data.allDay, data.startsAt, data.endsAt);
    const event = projectId
      ? await withWritableProject(
        projectId,
        req.userId!,
        async (access, session) => {
          const [created] = await Event.create(
            [{ ...data, endsAt, project: access.project.id, createdBy: req.userId }],
            { session },
          );
          return created;
        },
        "manageTasks",
      )
      : await Event.create({ ...data, endsAt, project: null, createdBy: req.userId });
    if (!projectId) await schedulePersonalSync(req.userId!);
    event.$session(null);
    await event.populate("project", "name archived");
    return res.status(201).json(event);
  });
  app.patch("/events/:eventId", async (req, res) => {
    const { projectId, ...data } = check(standaloneEventPatchInput, req.body);
    const { event, affectsPersonalCalendar } = await mongoose.connection.transaction(async (session) => {
      const current = await eventForUser(
        req.params.eventId,
        req.userId!,
        session,
      );
      if (!current) throw new HttpError(404, "event not found");
      const sourceId = idOf(current.project);
      const targetId = projectId === undefined ? sourceId : projectId || "";
      if (sourceId !== targetId && idOf(current.createdBy) !== req.userId)
        throw new HttpError(403, "only event creator can move event");
      // Check both the source and destination; an employee cannot move personal data into a project.
      for (const scope of [
        ...new Set([sourceId, targetId].filter(Boolean)),
      ].sort())
        await lockWritableProject(scope, req.userId!, session, "manageTasks");
      const endsAt = eventEnd(
        targetId, data.kind ?? current.kind, data.allDay ?? current.allDay,
        data.startsAt ?? current.startsAt, data.endsAt ?? current.endsAt,
      );
      current.set({ ...data, endsAt, project: targetId || null });
      await current.save({ session });
      return { event: current, affectsPersonalCalendar: !sourceId || !targetId };
    });
    if (affectsPersonalCalendar) await schedulePersonalSync(req.userId!);
    event.$session(null);
    await event.populate("project", "name archived");
    return res.json(event);
  });
  app.delete("/events/:eventId", async (req, res) => {
    const isPersonal = await mongoose.connection.transaction(async (session) => {
      const event = await eventForUser(
        req.params.eventId,
        req.userId!,
        session,
      );
      if (!event) throw new HttpError(404, "event not found");
      if (event.project)
        await lockWritableProject(
          idOf(event.project),
          req.userId!,
          session,
          "manageTasks",
        );
      await event.deleteOne({ session });
      return !event.project;
    });
    if (isPersonal) await schedulePersonalSync(req.userId!);
    return res.json({ ok: true });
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
      "manageTasks",
    );
    return res.json({ ok: true });
  });

}
