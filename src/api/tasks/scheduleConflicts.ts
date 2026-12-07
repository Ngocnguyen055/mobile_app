import type { ClientSession } from "mongoose";
import { findScheduleConflicts, type AssigneeWindow } from "../../shared/taskSchedule.ts";
import { Task } from "../models.ts";
import { accessibleProjectIds, idOf } from "../projectAccess.ts";

type ConflictProject = { name: string; archived?: boolean; parentProject?: { archived?: boolean } | null };

export async function reviewScheduleConflicts(
  actorId: string,
  projectId: string,
  changed: AssigneeWindow[],
  proposed: AssigneeWindow[],
  previous: AssigneeWindow[],
  session?: ClientSession,
) {
  const windows = changed.filter((row) => row.startsAt && row.dueAt && Date.parse(row.startsAt) < Date.parse(row.dueAt));
  if (!windows.length) return [];

  const projectIds = (await accessibleProjectIds(actorId, session)).filter((id) => id !== projectId);
  if (!projectIds.length) return findScheduleConflicts(windows, proposed, previous);

  const first = windows.reduce((value, row) => Math.min(value, Date.parse(row.startsAt!)), Infinity);
  const last = windows.reduce((value, row) => Math.max(value, Date.parse(row.dueAt!)), -Infinity);
  const other = await Task.find({
    project: { $in: projectIds },
    assignee: { $in: [...new Set(windows.map((row) => row.assigneeId))] },
    status: { $ne: "done" },
    startsAt: { $lt: new Date(last) },
    dueAt: { $gt: new Date(first) },
  }).select("title project assignee startsAt dueAt").sort({ _id: 1 }).session(session ?? null)
    .populate<{ project: ConflictProject | null }>({ path: "project", select: "name archived parentProject", populate: { path: "parentProject", select: "archived" } })
    .lean();
  const visible = other.flatMap((row) => !row.project || row.project.archived || row.project.parentProject?.archived ? [] : [{
    taskId: idOf(row._id), title: row.title, assigneeId: idOf(row.assignee), projectName: row.project.name,
    startsAt: row.startsAt?.toISOString(), dueAt: row.dueAt?.toISOString(),
  }]);
  return findScheduleConflicts(windows, [...proposed, ...visible], [...previous, ...visible]);
}
