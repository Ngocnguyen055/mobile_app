import type { Express } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { activityKinds, maxWorkLogMinutes } from "../../shared/projectTracking.ts";
import { check, objectId } from "../http/validation.ts";
import { Task } from "../models.ts";
import { HttpError, idOf, projectAccess, withWritableProject } from "../projectAccess.ts";
import { canManageTask } from "../tasks/scheduleReview.ts";
import { ProjectActivity, recordActivity, TaskWorkLog } from "./trackingModels.ts";

const pageSize = 20;
const logInput = z.object({
  minutes: z.number().int().min(1).max(maxWorkLogMinutes),
  note: z.string().trim().max(300).default(""),
  requestId: z.string().uuid(),
}).strict();

function cursorPage<T extends { _id: unknown }>(rows: T[]) {
  const items = rows.slice(0, pageSize);
  return { items, next: rows.length > pageSize ? idOf(items.at(-1)?._id) : null };
}

const taskPath = "/projects/:projectId/tasks/:taskId/work-logs";

export function installTrackingRoutes(app: Express) {
  app.get("/projects/:projectId/activity", async (req, res) => {
    const before = objectId.optional().parse(req.query.before);
    const kind = z.enum(activityKinds).optional().parse(req.query.kind);
    const { project } = await projectAccess(objectId.parse(req.params.projectId), req.userId!);
    const rows = await ProjectActivity.find({ project: project._id, ...(kind && { kind }), ...(before && { _id: { $lt: before } }) })
      .sort({ _id: -1 }).limit(pageSize + 1).select("-project").populate("actor assignee", "name").lean();
    return res.json(cursorPage(rows));
  });

  app.get(taskPath, async (req, res) => {
    const before = objectId.optional().parse(req.query.before);
    const task = new Types.ObjectId(objectId.parse(req.params.taskId));
    const { project } = await projectAccess(objectId.parse(req.params.projectId), req.userId!);
    if (!await Task.exists({ project: project._id, _id: task })) throw new HttpError(404, "Không tìm thấy công việc.");
    const match = { project: project._id, task, removedAt: null };
    const rows = await TaskWorkLog.aggregate<{ items: { _id: Types.ObjectId }[]; totals: { minutes: number }[] }>([
      { $match: match },
      { $sort: { _id: -1 } },
      { $facet: {
        items: [
          ...(before ? [{ $match: { _id: { $lt: new Types.ObjectId(before) } } }] : []),
          { $limit: pageSize + 1 },
          { $project: { actor: 1, minutes: 1, note: 1, createdAt: 1 } },
        ],
        totals: [{ $group: { _id: null, minutes: { $sum: "$minutes" } } }],
      } },
    ]);
    const [page] = rows;
    const items = await TaskWorkLog.populate(page.items, { path: "actor", select: "name" });
    return res.json({ ...cursorPage(items), totalMinutes: page.totals[0]?.minutes ?? 0 });
  });

  app.post(taskPath, async (req, res) => {
    const taskId = objectId.parse(req.params.taskId);
    const data = check(logInput, req.body);
    const actor = req.userId!;
    await withWritableProject(objectId.parse(req.params.projectId), actor, async (access, session) => {
      const project = access.project._id;
      const task = await Task.findOne({ _id: taskId, project }).select("assignee title").session(session);
      if (!task) throw new HttpError(404, "Không tìm thấy công việc.");
      const key = { project, task: task._id, actor, requestId: data.requestId };
      const existing = await TaskWorkLog.findOne(key).session(session);
      if (existing) {
        if (existing.minutes !== data.minutes || existing.note !== data.note)
          throw new HttpError(409, "Mục ghi giờ đã được lưu với thông tin khác. Hãy tải lại.");
        return;
      }
      const assignee = idOf(task.assignee);
      if (assignee !== actor && !canManageTask(access, assignee))
        throw new HttpError(403, "Chỉ người được giao hoặc quản lý mới có thể ghi giờ.");
      await TaskWorkLog.create([{ ...key, minutes: data.minutes, note: data.note }], { session });
      await recordActivity(access.project.id, actor, "time_logged", session, { taskId, title: task.title, minutes: data.minutes });
    });
    return res.status(200).json({ ok: true });
  });

  app.delete(`${taskPath}/:logId`, async (req, res) => {
    const task = objectId.parse(req.params.taskId);
    const logId = objectId.parse(req.params.logId);
    const actor = req.userId!;
    await withWritableProject(objectId.parse(req.params.projectId), actor, async ({ project }, session) => {
      const entry = await TaskWorkLog.findOne({ _id: logId, project: project._id, task, actor }).session(session);
      if (!entry) throw new HttpError(404, "Không tìm thấy mục ghi giờ của bạn.");
      if (entry.removedAt) return;
      const current = await Task.findOne({ _id: task, project: project._id }).select("title").session(session);
      entry.removedAt = new Date();
      await entry.save({ session });
      await recordActivity(project.id, actor, "time_removed", session, { taskId: task, title: current?.title, minutes: entry.minutes });
    });
    return res.json({ ok: true });
  });
}
