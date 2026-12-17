import type { Express } from "express";
import {
  Project,
  Task,
  User
} from "../models.ts";
import {
  accessibleProjectIds,
  effectiveTaskStatus,
  idOf,
  projectAccess,
  projectMemberIds,
} from "../projectAccess.ts";

import { projectId } from "./mutations.ts";
import { TaskWorkLog } from "./trackingModels.ts";
import { summarizeEffort } from "../../shared/projectTracking.ts";

async function progressScopes(id: string, userId: string) {
  const { project } = await projectAccess(id, userId);
  if (project.kind !== "hierarchical" || project.parentProject) return [project];
  return [project, ...await Project.find({
    parentProject: project._id, _id: { $in: await accessibleProjectIds(userId) },
  })];
}

export function installProjectProgressRoutes(app: Express) {
  app.get("/projects/:projectId/effort", async (req, res) => {
    const scopes = await progressScopes(projectId(req), req.userId!);
    const project = { $in: scopes.map(scope => scope._id) };
    const [tasks, entries] = await Promise.all([
      Task.find({ project }).select("project title estimatedMinutes").lean(),
      TaskWorkLog.aggregate<{ _id: unknown; minutes: number }>([
        { $match: { project, removedAt: null } },
        { $group: { _id: "$task", minutes: { $sum: "$minutes" } } },
      ]),
    ]);
    return res.json(summarizeEffort(tasks.map(task => ({
      _id: idOf(task._id), project: idOf(task.project), title: task.title, estimatedMinutes: task.estimatedMinutes,
    })), new Map(entries.map(item => [idOf(item._id), item.minutes]))));
  });
  app.get("/projects/:projectId/progress", async (req, res) => {
    const scopes = await progressScopes(projectId(req), req.userId!);
    const tasks = await Task.find({
      project: { $in: scopes.map((p) => p._id) },
    })
      .sort({ dueAt: 1 })
      .lean();
    const users = await User.find({
      _id: { $in: [...new Set(scopes.flatMap(projectMemberIds))] },
    })
      .select("name email")
      .lean();
    const now = Date.now();
    const withStatus = tasks.map((task) => ({
      ...task,
      effectiveStatus: effectiveTaskStatus(task, now),
      projectName: scopes.find((p) => p.id === idOf(task.project))?.name,
    }));
    const count = (scopeTasks: typeof withStatus) => ({
      total: scopeTasks.length,
      done: scopeTasks.filter((t) => t.status === "done").length,
      dueSoon: scopeTasks.filter(
        (t) =>
          t.status !== "done" &&
          t.dueAt &&
          +t.dueAt >= now &&
          +t.dueAt < now + 86400000,
      ).length,
      overdue: scopeTasks.filter((t) => t.effectiveStatus === "overdue").length,
    });
    return res.json({
      ...count(withStatus),
      byProject: scopes.map((p) => ({
        projectId: p.id,
        name: p.name,
        ...count(withStatus.filter((t) => idOf(t.project) === p.id)),
      })),
      byPerson: [...users.map(user => ({ id: idOf(user._id), name: user.name })),
        ...(withStatus.some(task => !task.assignee) ? [{ id: "", name: "" }] : [])].map((user) => {
        const mine = withStatus.filter(
          (t) => idOf(t.assignee) === user.id,
        );
        return {
          userId: user.id,
          name: user.name,
          ...count(mine),
          tasks: mine,
        };
      }),
    });
  });
}
