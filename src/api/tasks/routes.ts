import { ScheduleRevision, Task } from "../models.ts";
import {
  emitNotification
} from "../notifications.ts";
import {
  HttpError,
  accessibleProjectIds,
  effectiveTaskStatus,
  idOf,
  projectAccess,
  projectMemberIds,
  requirePermission,
  requireWritable,
  withWritableProject,
} from "../projectAccess.ts";

import type { Express } from "express";
import { ownProject } from "../http/projectContext.ts";
import { check, objectId } from "../http/validation.ts";
import { recordTaskProgress, validateTaskProgress, validateTaskSchedule } from "./dependencies.ts";
import { applyReviewedMoves, canManageTask, reviewTaskSchedule } from "./scheduleReview.ts";
import { taskInput, taskPatchInput, taskScheduleInput } from "./schemas.ts";

export function installTaskRoutes(app: Express) {
  app.get("/my-tasks", async (req, res) => {
    const projectIds = await accessibleProjectIds(req.userId!);
    const tasks = await Task.find({ assignee: req.userId, project: { $in: projectIds } })
      .populate("project", "name archived")
      .select("-__v")
      .lean();
    res.json(tasks.filter((task) => task.project));
  });

  app.get("/projects/:projectId/tasks", async (req, res) => {
    const project = await ownProject(req, res);
    if (project)
      res.json(
        (
          await Task.find({ project: project.id })
            .sort({ dueAt: 1 })
            .populate("assignee", "name email")
        ).map((task) => ({
          ...task.toObject(),
          effectiveStatus: effectiveTaskStatus(task),
        })),
      );
  });
  app.get("/projects/:projectId/schedule-history", async (req, res) => {
    const before = objectId.optional().parse(req.query.before);
    const access = await projectAccess(String(req.params.projectId), req.userId!);
    const rows = await ScheduleRevision.find({ project: access.project.id, ...(before && { _id: { $lt: before } }) })
      .sort({ _id: -1 }).limit(21).select("-__v -project").populate("actor", "name").lean();
    const items = rows.slice(0, 20);
    return res.json({ items, next: rows.length > 20 ? idOf(items.at(-1)?._id) : null });
  });
  app.post("/projects/:projectId/tasks", async (req, res) => {
    const data = check(taskInput, req.body);
    const task = await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        const project = access.project;
        if (data.assignee && !projectMemberIds(project).includes(data.assignee))
          throw new HttpError(400, "assignee not a member");
        if (data.dependencies?.length) {
          if (!canManageTask(access, data.assignee ?? ""))
            throw new HttpError(403, "Chỉ cấp trên có thể thiết lập quan hệ phụ thuộc.");
          await validateTaskSchedule(project.id, data, session);
        }
        const now = new Date();
        await validateTaskProgress(project.id, "todo", data.status, data.dependencies, now, session);
        const [created] = await Task.create(
          [{ ...data, ...recordTaskProgress(data.status, undefined, now), project: project.id }],
          { session },
        );
        if (data.assignee)
          await emitNotification({
            actorId: req.userId!,
            recipientIds: [data.assignee],
            projectId: project.id,
            type: "task_assigned",
            title: `Bạn được giao task: ${created.title}`,
            entityId: created.id,
            session,
          });
        return created;
      },
      "manageProject",
    );
    return res.status(201).json(task);
  });
  app.post("/projects/:projectId/tasks/:taskId/schedule-preview", async (req, res) => {
    const { version, ...data } = check(taskScheduleInput, req.body);
    const taskId = objectId.parse(req.params.taskId).toLowerCase();
    const access = await projectAccess(String(req.params.projectId), req.userId!);
    requireWritable(access);
    requirePermission(access, "manageProject");
    if (data.assignee && !projectMemberIds(access.project).includes(data.assignee))
      throw new HttpError(400, "assignee not a member");
    const { preview } = await reviewTaskSchedule(access, req.userId!, taskId, version, data);
    return res.json(preview);
  });
  app.patch("/projects/:projectId/tasks/:taskId", async (req, res) => {
    const { version, scheduleToken, overrides, acceptScheduleConflicts, ...data } = check(taskPatchInput, req.body);
    if (!scheduleToken && (overrides?.length || acceptScheduleConflicts))
      throw new HttpError(400, "Hãy kiểm tra tác động trước khi áp dụng lịch sửa tay.");
    if (scheduleToken && data.status)
      throw new HttpError(400, "Hãy lưu lịch và cập nhật trạng thái qua hai thao tác riêng.");
    const task = await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        const project = access.project;
        if (data.assignee && !projectMemberIds(project).includes(data.assignee))
          throw new HttpError(400, "assignee not a member");
        const current = await Task.findOne({
          _id: req.params.taskId,
          project: project.id,
          version,
        }).session(session);
        if (!current)
          throw new HttpError(409, "task missing or version conflict; reload");
        const assigneeId = idOf(current.assignee);
        if (!canManageTask(access, assigneeId)) {
          const statusOnly =
            data.status !== undefined && Object.keys(data).length === 1;
          if (!statusOnly)
            throw new HttpError(403, "Chỉ cấp trên có thể sửa thông tin công việc.");
          if (assigneeId !== req.userId)
            throw new HttpError(
              403,
              "Chỉ người được giao hoặc cấp trên có thể cập nhật trạng thái công việc.",
            );
        }
        const review = scheduleToken && await reviewTaskSchedule(access, req.userId!, String(current._id), version, { ...data, overrides }, session);
        if (review && review.preview.token !== scheduleToken)
          throw new HttpError(409, "Lịch đã thay đổi. Hãy xem lại tác động trước khi lưu.", "SCHEDULE_STALE");
        if (review && review.preview.conflicts.length && !acceptScheduleConflicts)
          throw new HttpError(409, "Hãy xem các khoảng trùng giờ và xác nhận trước khi áp dụng.", "SCHEDULE_CONFLICTS");
        const startsAt =
          data.startsAt === undefined
            ? current.startsAt
            : data.startsAt
              ? new Date(data.startsAt)
              : null;
        const dueAt =
          data.dueAt === undefined
            ? current.dueAt
            : data.dueAt
              ? new Date(data.dueAt)
              : null;
        if (startsAt && dueAt && +startsAt >= +dueAt)
          throw new HttpError(400, "task start must be before due date");
        const dependencies = data.dependencies ?? current.dependencies;
        if (!review && (
          data.dependencies !== undefined ||
          startsAt?.getTime() !== current.startsAt?.getTime() ||
          dueAt?.getTime() !== current.dueAt?.getTime()
        )) {
          await validateTaskSchedule(project.id, {
            _id: current._id,
            title: data.title ?? current.title,
            startsAt,
            dueAt,
            dependencies,
          }, session);
        }
        const now = new Date();
        if (data.status)
          await validateTaskProgress(project.id, current.status, data.status, dependencies, now, session);
        const updated = await Task.findOneAndUpdate(
          {
            _id: req.params.taskId,
            project: project.id,
            version,
          },
          { $set: { ...data, ...recordTaskProgress(data.status, current, now) }, $inc: { version: 1 } },
          { new: true, session },
        );
        if (!updated)
          throw new HttpError(409, "task missing or version conflict; reload");
        if (review) await applyReviewedMoves(review, access, req.userId!, session);
        await emitNotification({
          actorId: req.userId!,
          recipientIds: projectMemberIds(project),
          projectId: project.id,
          type: "task_updated",
          title: `Task cập nhật: ${updated.title}`,
          entityId: updated.id,
          taskStatus: updated.status,
          session,
        });
        if (data.assignee && assigneeId !== data.assignee)
          await emitNotification({
            actorId: req.userId!,
            recipientIds: [data.assignee],
            projectId: project.id,
            type: "task_assigned",
            title: `Bạn được giao task: ${updated.title}`,
            entityId: updated.id,
            session,
          });
        return updated;
      },
    );
    return res.json(task);
  });
  app.delete("/projects/:projectId/tasks/:taskId", async (req, res) => {
    await withWritableProject(
      String(req.params.projectId),
      req.userId!,
      async (access, session) => {
        const filter = { _id: req.params.taskId, project: access.project.id };
        const task = await Task.findOne(filter).session(session);
        if (!task) return;
        if (!canManageTask(access, idOf(task.assignee)))
          throw new HttpError(403, "Chỉ cấp trên có thể xóa công việc.");
        const dependent = await Task.findOne({
          project: access.project.id,
          "dependencies.predecessorId": task._id,
        }).select("title").session(session);
        if (dependent)
          throw new HttpError(409, `“${dependent.title}” đang phụ thuộc vào “${task.title}”. Hãy gỡ quan hệ trong công việc phụ thuộc trước khi xóa.`);
        await Task.deleteOne(filter, { session });
      },
      "manageProject",
    );
    return res.json({ ok: true });
  });

}
