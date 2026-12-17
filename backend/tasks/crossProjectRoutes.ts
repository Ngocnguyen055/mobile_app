import type { Express } from "express";
import { z } from "zod";
import { CrossProjectLink, Project, Task } from "../models.ts";
import { emitNotification } from "../notifications.ts";
import { accessibleProjectIds, HttpError, idOf, projectAccess, withWritableProject, type ProjectAccess } from "../projectAccess.ts";
import type { ClientSession } from "mongoose";
import { objectId } from "../http/validation.ts";
import type { CrossProjectTask } from "../../shared/crossProjectLinks.ts";
import { canManageTask } from "./scheduleReview.ts";

const base = "/projects/:projectId/tasks/:taskId/cross-project-links";
const regexLiteral = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function taskInProject(projectId: string, taskId: string, session?: ClientSession) {
  const task = await Task.findOne({ _id: taskId, project: projectId }).select("assignee").session(session ?? null);
  if (!task) throw new HttpError(404, "Không tìm thấy công việc.");
  return task;
}

function checkLinkEdit(access: ProjectAccess, assignee: unknown, creating = true) {
  if (!access.project.parentProject || !canManageTask(access, idOf(assignee)))
    throw new HttpError(403, "Bạn không có quyền chỉnh liên kết cho công việc này.");
  if (creating && !access.root.allowCrossProjectLinks)
    throw new HttpError(403, "Chủ dự án tổng chưa bật liên kết giữa các dự án con.");
}

export function installCrossProjectRoutes(app: Express) {
  app.get(base, async (req, res) => {
    const userId = req.userId!;
    const taskId = objectId.parse(req.params.taskId);
    const access = await projectAccess(String(req.params.projectId), userId);
    const task = await taskInProject(access.project.id, taskId);
    const editable = !!access.root.allowCrossProjectLinks && !!access.project.parentProject &&
      !access.archived && canManageTask(access, idOf(task.assignee));
    if (!access.root.allowCrossProjectLinks || !access.project.parentProject)
      return res.json({ links: [], editable });
    const links = await CrossProjectLink.find({ targetTask: taskId, targetProject: access.project.id })
      .sort({ createdAt: 1 }).lean();
    if (!links.length) return res.json({ links: [], editable });
    const allowed = await accessibleProjectIds(userId);
    const projects = await Project.find({
      _id: { $in: allowed.filter((id) => links.some((link) => idOf(link.sourceProject) === id)) },
      deletedAt: null, parentProject: access.root._id,
    }).select("name").lean();
    const names = new Map(projects.map((row) => [idOf(row._id), row.name]));
    const tasks = await Task.find({
      project: { $in: [...names.keys()] }, _id: { $in: links.map((link) => link.sourceTask) },
    }).select("project title status").lean();
    const byId = new Map(tasks.map((row) => [idOf(row._id), row]));
    return res.json({ editable, links: links.map((link) => {
      const row = byId.get(idOf(link.sourceTask));
      const projectName = names.get(idOf(link.sourceProject));
      const predecessor = row && projectName && idOf(row.project) === idOf(link.sourceProject)
        ? { _id: idOf(row._id), projectId: idOf(row.project), projectName, title: row.title, status: row.status } : null;
      return { _id: idOf(link._id), predecessor };
    }) });
  });

  app.get(`${base}/candidates`, async (req, res) => {
    const userId = req.userId!;
    const access = await projectAccess(String(req.params.projectId), userId);
    const task = await taskInProject(access.project.id, objectId.parse(req.params.taskId));
    checkLinkEdit(access, task.assignee);
    const q = z.string().trim().max(100).parse(req.query.q ?? "");
    const allowed = (await accessibleProjectIds(userId)).filter((id) => id !== access.project.id);
    const siblings = await Project.find({ _id: { $in: allowed }, parentProject: access.root._id, deletedAt: null })
      .select("name").lean();
    const names = new Map(siblings.map((row) => [idOf(row._id), row.name]));
    const tasks = await Task.find({ project: { $in: [...names.keys()] }, ...(q && { title: new RegExp(regexLiteral(q), "i") }) })
      .select("project title status").sort({ updatedAt: -1 }).limit(30).lean();
    const rows: CrossProjectTask[] = tasks.map((row) => ({
      _id: idOf(row._id), projectId: idOf(row.project), projectName: names.get(idOf(row.project))!,
      title: row.title, status: row.status,
    }));
    return res.json(rows);
  });

  app.post(base, async (req, res) => {
    const userId = req.userId!;
    const taskId = objectId.parse(req.params.taskId);
    const input = z.object({ sourceProjectId: objectId, sourceTaskId: objectId }).strict().parse(req.body);
    await withWritableProject(String(req.params.projectId), userId, async (access, session) => {
      const task = await taskInProject(access.project.id, taskId, session);
      checkLinkEdit(access, task.assignee);
      const source = await projectAccess(input.sourceProjectId, userId, session);
      if (!source.project.parentProject || source.root.id !== access.root.id || source.project.id === access.project.id)
        throw new HttpError(400, "Hãy chọn công việc từ một dự án con khác trong cùng nhóm.");
      await taskInProject(source.project.id, input.sourceTaskId, session);
      const key = { targetTask: taskId, sourceTask: input.sourceTaskId };
      const existing = await CrossProjectLink.find({ targetTask: taskId }).select("sourceTask").session(session).lean();
      if (existing.some((row) => idOf(row.sourceTask) === input.sourceTaskId)) return;
      if (existing.length >= 20) throw new HttpError(409, "Một công việc có thể theo dõi tối đa 20 việc ở nhánh khác.");
      await CrossProjectLink.updateOne(key, {
        $setOnInsert: { ...key, targetProject: access.project._id, sourceProject: source.project._id },
      }, { upsert: true, session });
    });
    return res.status(204).end();
  });

  app.delete(`${base}/:linkId`, async (req, res) => {
    const userId = req.userId!;
    const taskId = objectId.parse(req.params.taskId);
    const id = objectId.parse(req.params.linkId);
    await withWritableProject(String(req.params.projectId), userId, async (access, session) => {
      const task = await taskInProject(access.project.id, taskId, session);
      checkLinkEdit(access, task.assignee, false);
      await CrossProjectLink.deleteOne({ _id: id, targetTask: taskId, targetProject: access.project._id }, { session });
    });
    return res.status(204).end();
  });
}

export async function notifyCrossProjectCompletion(access: ProjectAccess, sourceTaskId: string, session: ClientSession) {
  if (!access.root.allowCrossProjectLinks || !access.project.parentProject) return;
  const links = await CrossProjectLink.find({ sourceProject: access.project._id, sourceTask: sourceTaskId })
    .select("targetProject targetTask").session(session).lean();
  if (!links.length) return;
  const projects = await Project.find({
    _id: { $in: links.map((link) => link.targetProject) }, parentProject: access.root._id, deletedAt: null, archived: false,
  }).select("_id").session(session).lean();
  const targets = await Task.find({
    _id: { $in: links.map((link) => link.targetTask) }, project: { $in: projects.map((project) => project._id) },
    status: { $ne: "done" }, assignee: { $ne: null },
  }).select("project title assignee").session(session).lean();
  for (const task of targets) {
    if (!task.assignee) continue;
    await emitNotification({
      recipientIds: [idOf(task.assignee)], projectId: idOf(task.project), type: "task_dependency_completed",
      title: "Một công việc liên kết ở dự án khác đã hoàn thành",
      body: `Mở “${task.title}” để xem các liên kết bạn có quyền đọc.`,
      entityId: idOf(task._id), session,
    });
  }
}
