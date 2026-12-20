import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { dependencyMilestones, nextTaskStatuses } from "../../shared/taskDependencyProgress.ts";
import { sameChecklistTitles } from "../../shared/taskDetails.ts";
import { CrossProjectLink, ScheduleRevision, Task } from "../models.ts";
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
import { installCrossProjectRoutes, notifyCrossProjectCompletion } from "./crossProjectRoutes.ts";
import { taskInput, taskPatchInput, taskScheduleInput } from "./schemas.ts";
import { recordActivity, TaskWorkLog } from "../projects/trackingModels.ts";

export function installTaskRoutes(app: Express) {
  installCrossProjectRoutes(app);
  app.get("/my-tasks", async (req, res) => {
    const projectIds = await accessibleProjectIds(req.userId!);
    const tasks = await Task.find({ assignee: req.userId, project: { $in: projectIds } })
      .populate({
        path: "project",
        select: "name archived kind parentProject",
        populate: { path: "parentProject", select: "name" },
      })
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
    return res.status(201).json(await createTask(req.userId!, String(req.params.projectId), req.body));
  });
  app.post("/projects/:projectId/tasks/:taskId/schedule-preview", async (req, res) => {
    const { version, ...data } = check(taskScheduleInput, req.body);
    const taskId = objectId.parse(req.params.taskId).toLowerCase();
    const access = await projectAccess(String(req.params.projectId), req.userId!);
    requireWritable(access);
    requirePermission(access, "manageProject");
    if (data.assignee && !projectMemberIds(access.project).includes(data.assignee))
      throw new HttpError(400, "assignee not a member");
    if (data.assignee && !canManageTask(access, data.assignee))
      throw new HttpError(403, "Bạn không thể giao việc cho chủ dự án tổng.");
    const { preview } = await reviewTaskSchedule(access, req.userId!, taskId, version, data);
    return res.json(preview);
  });
  app.patch("/projects/:projectId/tasks/:taskId", async (req, res) => {
    return res.json(await editTask(req.userId!, String(req.params.projectId), String(req.params.taskId), req.body));
  });
  app.delete("/projects/:projectId/tasks/:taskId", async (req, res) => {
    return res.json(await removeTask(req.userId!, String(req.params.projectId), String(req.params.taskId)));
  });

}

export async function createTask(userId: string, scopeId: string, body: unknown) {
  const data = check(taskInput, body);
  const task = await withWritableProject(
    scopeId,
    userId,
    async (access, session) => {
      const project = access.project;
      if (isProjectGroup(project)) throw new HttpError(403, "Hãy mở một dự án con để tạo công việc.");
      if (data.assignee && !projectMemberIds(project).includes(data.assignee))
        throw new HttpError(400, "assignee not a member");
      if (!canManageTask(access, data.assignee ?? ""))
        throw new HttpError(403, "Bạn không thể giao việc cho chủ dự án tổng.");
      if (project.reviewRequired && data.status !== "todo")
        throw new HttpError(400, "Công việc mới bắt đầu ở trạng thái Cần làm.");
      if (data.dependencies?.length) await validateTaskSchedule(project.id, data, session);
      const now = new Date();
      await validateTaskProgress(project.id, "todo", data.status, data.dependencies, now, session);
      const [created] = await Task.create(
        [{ ...data, ...recordTaskProgress(data.status, undefined, now), project: project.id }],
        { session },
      );
      await recordActivity(project.id, userId, "task_created", session, { taskId: created.id, title: created.title });
      if (data.assignee)
        await emitNotification({
          actorId: userId,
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
  return task;
}

export async function editTask(userId: string, scopeId: string, taskId: string, body: unknown) {
  const { version, scheduleToken, overrides, acceptScheduleConflicts, workflowNote, ...data } = check(taskPatchInput, body);
  if (!scheduleToken && (overrides?.length || acceptScheduleConflicts))
    throw new HttpError(400, "Hãy kiểm tra tác động trước khi áp dụng lịch sửa tay.");
  if (scheduleToken && data.status)
    throw new HttpError(400, "Hãy lưu lịch và cập nhật trạng thái qua hai thao tác riêng.");
  const task = await withWritableProject(
    scopeId,
    userId,
    async (access, session) => {
      const project = access.project;
      if (data.assignee && !projectMemberIds(project).includes(data.assignee))
        throw new HttpError(400, "assignee not a member");
      const current = await Task.findOne({
        _id: taskId,
        project: project.id,
        version,
      }).session(session);
      if (!current)
        throw new HttpError(409, "task missing or version conflict; reload");
      const assigneeId = idOf(current.assignee);
      const canManage = canManageTask(access, assigneeId);
      const checklistProgressOnly = data.checklist !== undefined && Object.keys(data).length === 1 &&
        sameChecklistTitles(current.checklist ?? [], data.checklist);
      if (data.assignee && data.assignee !== assigneeId && !canManageTask(access, data.assignee))
        throw new HttpError(403, "Bạn không thể giao việc cho chủ dự án tổng.");
      if (!canManage) {
        const statusOnly =
          data.status !== undefined && Object.keys(data).length === 1;
        const canCheckItems = checklistProgressOnly && (current.status === "todo" || current.status === "doing" || current.status === "changes");
        if (!statusOnly && !canCheckItems)
          throw new HttpError(403, "Chỉ cấp trên có thể sửa thông tin công việc.");
        if (assigneeId !== userId)
          throw new HttpError(
            403,
            "Chỉ người được giao hoặc cấp trên có thể cập nhật tiến độ công việc.",
          );
      }
      if (workflowNote !== undefined && data.status !== "review" && data.status !== "changes")
        throw new HttpError(400, "Chỉ gửi ghi chú khi nộp bài hoặc yêu cầu sửa.");
      if (data.status && data.status !== current.status) {
        const canReview = canManage && (access.role !== "MANAGER" || assigneeId !== userId);
        const allowed = nextTaskStatuses(current.status, !!project.reviewRequired, canReview);
        if (!allowed.includes(data.status))
          throw new HttpError(403, "Bạn không thể chuyển công việc sang trạng thái này.");
        if (data.status === "review" && assigneeId !== userId)
          throw new HttpError(400, "Người được giao cần tự nộp kết quả để gửi duyệt.");
        if (data.status === "changes" && !workflowNote)
          throw new HttpError(400, "Hãy ghi rõ nội dung cần sửa.");
        if (data.status === "review" && !workflowNote)
          throw new HttpError(400, "Hãy nhập mô tả kết quả hoặc liên kết bàn giao.");
      } else if (workflowNote !== undefined) {
        throw new HttpError(400, "Ghi chú cần đi kèm với thay đổi trạng thái.");
      }
      if (data.assignee !== undefined && data.assignee !== assigneeId &&
          (current.status === "review" || data.status === "review"))
        throw new HttpError(409, "Hãy xử lý duyệt việc trước khi đổi người thực hiện.");
      const review = scheduleToken && await reviewTaskSchedule(access, userId, String(current._id), version, { ...data, overrides }, session);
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
          _id: taskId,
          project: project.id,
          version,
        },
        { $set: {
          ...data,
          ...recordTaskProgress(data.status, current, now),
          ...(data.status === "review" && workflowNote !== undefined && { submission: workflowNote, reviewNote: "" }),
          ...(data.status === "changes" && workflowNote !== undefined && { reviewNote: workflowNote }),
        }, $inc: { version: 1 } },
        { new: true, session },
      );
      if (!updated)
        throw new HttpError(409, "task missing or version conflict; reload");
      if (review) await applyReviewedMoves(review, access, userId, session);
      if (checklistProgressOnly) return updated;
      const activityTask = { taskId: updated.id, title: updated.title };
      if (updated.status !== current.status) {
        await recordActivity(project.id, userId, "task_status", session, {
          ...activityTask, fromStatus: current.status, toStatus: updated.status,
        });
      }
      if (idOf(updated.assignee) !== assigneeId) {
        await recordActivity(project.id, userId, "task_assignment", session, {
          ...activityTask, assignee: idOf(updated.assignee) || null,
        });
      }
      const movedCount = review ? review.preview.moves.length : 0;
      if (movedCount || +new Date(current.startsAt ?? 0) !== +new Date(updated.startsAt ?? 0) ||
          +new Date(current.dueAt ?? 0) !== +new Date(updated.dueAt ?? 0)) {
        await recordActivity(project.id, userId, "task_schedule", session, {
          ...activityTask, fromDue: current.dueAt, toDue: updated.dueAt, movedCount,
        });
      }
      await emitNotification({
        actorId: userId,
        recipientIds: data.status === "review"
          ? [idOf(project.manager || access.root.owner), idOf(access.root.owner)]
          : projectMemberIds(project),
        includeOwner: data.status === "review",
        projectId: project.id,
        type: "task_updated",
        title: data.status === "review" ? `Chờ duyệt: ${updated.title}`
          : data.status === "changes" ? `Cần sửa: ${updated.title}`
          : `Đã cập nhật: ${updated.title}`,
        entityId: updated.id,
        taskStatus: updated.status,
        session,
      });
      if (current.status !== "done" && data.status === "done") {
        const successors = await Task.find({
          project: project.id,
          status: { $ne: "done" },
          assignee: { $ne: null },
          "dependencies.predecessorId": current._id,
        }).select("assignee dependencies title").session(session).lean();
        for (const successor of successors) {
          if (!successor.assignee || !successor.dependencies?.some((link) =>
            idOf(link.predecessorId) === current.id && dependencyMilestones[link.type][0] === "finish")) continue;
          await emitNotification({
            recipientIds: [idOf(successor.assignee)],
            projectId: project.id,
            type: "task_dependency_completed",
            title: `Việc liên kết đã hoàn thành: ${updated.title}`,
            body: `Kiểm tra điều kiện còn lại của “${successor.title}”.`,
            entityId: idOf(successor._id),
            session,
          });
        }
      }
      if (current.status !== "done" && data.status === "done")
        await notifyCrossProjectCompletion(access, current.id, session);
      if (data.assignee && assigneeId !== data.assignee)
        await emitNotification({
          actorId: userId,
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
  return task;
}

export async function removeTask(userId: string, scopeId: string, taskId: string, expectedVersion?: number) {
  await withWritableProject(
    scopeId,
    userId,
    async (access, session) => {
      const filter = { _id: taskId, project: access.project.id };
      const task = await Task.findOne(filter).session(session);
      if (!task && expectedVersion === undefined) return;
      if (!task || expectedVersion !== undefined && task.version !== expectedVersion)
        throw new HttpError(409, "Task changed. Please reload.");
      if (!canManageTask(access, idOf(task.assignee)))
        throw new HttpError(403, "Chỉ cấp trên có thể xóa công việc.");
      const dependent = await Task.findOne({
        project: access.project.id,
        "dependencies.predecessorId": task._id,
      }).select("title").session(session);
      if (dependent)
        throw new HttpError(409, `“${dependent.title}” đang phụ thuộc vào “${task.title}”. Hãy gỡ quan hệ trong công việc phụ thuộc trước khi xóa.`);
      if (access.project.parentProject)
        await CrossProjectLink.deleteMany({ $or: [{ sourceTask: task._id }, { targetTask: task._id }] }, { session });
      await TaskWorkLog.deleteMany({ project: access.project._id, task: task._id }, { session });
      await Task.deleteOne(filter, { session });
      await recordActivity(access.project.id, userId, "task_deleted", session, { taskId: task.id, title: task.title });
    },
    "manageProject",
  );
  return { ok: true };
}
