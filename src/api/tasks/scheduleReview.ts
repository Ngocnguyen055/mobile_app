import { createHash } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import { planScheduleChange, type ScheduleOverride, type SchedulePreview } from "../../shared/taskSchedule.ts";
import type { TaskDependencyType, TaskWorkflowStatus } from "../../shared/taskDependencyProgress.ts";
import { ScheduleRevision, Task } from "../models.ts";
import { emitNotification } from "../notifications.ts";
import { HttpError, idOf, type ProjectAccess } from "../projectAccess.ts";
import { reviewScheduleConflicts } from "./scheduleConflicts.ts";

export function canManageTask(access: ProjectAccess, assigneeId: string) {
  return access.permissions.manageProject &&
    (access.role !== "MANAGER" || assigneeId !== idOf(access.root.owner));
}

type TaskSnapshot = {
  _id: Types.ObjectId;
  version: number;
  title: string;
  assignee?: Types.ObjectId | null;
  status: TaskWorkflowStatus;
  startsAt?: Date | null;
  dueAt?: Date | null;
  dependencies?: readonly { predecessorId: Types.ObjectId; type: TaskDependencyType; lagMinutes?: number }[];
};

type ScheduleEdit = {
  title?: string;
  assignee?: string | null;
  startsAt?: string | null;
  dueAt?: string | null;
  dependencies?: readonly { predecessorId: string; type: TaskDependencyType; lagMinutes?: number }[];
  overrides?: ScheduleOverride[];
};

const canonicalDate = (value?: string | null) => value ? new Date(value).toISOString() : null;

export async function reviewTaskSchedule(
  access: ProjectAccess,
  actorId: string,
  taskId: string,
  version: number,
  edit: ScheduleEdit,
  session?: ClientSession,
) {
  const projectId = access.project.id;
  const rows = await Task.find({ project: projectId })
    .select("title status assignee startsAt dueAt dependencies version")
    .sort({ _id: 1 }).session(session ?? null).lean<TaskSnapshot[]>();
  const byId = new Map(rows.map((task) => [String(task._id), task]));
  const current = byId.get(taskId);
  if (!current || current.version !== version)
    throw new HttpError(409, "Công việc đã thay đổi. Hãy tải lại để xem lịch mới nhất.", "SCHEDULE_STALE");
  if (!canManageTask(access, idOf(current.assignee)))
    throw new HttpError(403, "Bạn không có quyền đổi lịch công việc này.");

  const tasks = rows.map((task) => ({
    _id: String(task._id),
    title: task.title,
    status: task.status,
    startsAt: task.startsAt?.toISOString() ?? null,
    dueAt: task.dueAt?.toISOString() ?? null,
    dependencies: task.dependencies?.map((link) => ({ ...link, predecessorId: String(link.predecessorId) })),
  }));
  const original = tasks.find((task) => task._id === taskId)!;
  const draft = {
    ...original,
    title: edit.title ?? original.title,
    startsAt: edit.startsAt === undefined ? original.startsAt : canonicalDate(edit.startsAt),
    dueAt: edit.dueAt === undefined ? original.dueAt : canonicalDate(edit.dueAt),
    dependencies: edit.dependencies ?? original.dependencies,
  };
  if (draft.startsAt && draft.dueAt && Date.parse(draft.startsAt) >= Date.parse(draft.dueAt))
    throw new HttpError(400, "Thời gian kết thúc phải sau thời gian bắt đầu.");

  const overrides = (edit.overrides ?? []).map(({ taskId, startsAt, dueAt }) => ({ taskId, startsAt: canonicalDate(startsAt)!, dueAt: canonicalDate(dueAt)! }))
    .sort((a, b) => a.taskId.localeCompare(b.taskId));
  const { editable, chain, ...plan } = planScheduleChange(tasks, draft, (id) => canManageTask(access, idOf(byId.get(id)?.assignee)), overrides);
  const moves = plan.moves.map((move) => ({
    ...move,
    assigneeId: idOf(byId.get(move.taskId)?.assignee) || null,
    causeTitle: move.cause ? (move.cause.predecessorId === taskId ? draft.title : byId.get(move.cause.predecessorId)?.title) : undefined,
  }));
  const assignee = edit.assignee === undefined ? idOf(current.assignee) : edit.assignee;
  const rootChanged = original.startsAt !== draft.startsAt || original.dueAt !== draft.dueAt;
  const changedIds = new Set(moves.map((move) => move.taskId));
  if (rootChanged || assignee !== idOf(current.assignee)) changedIds.add(taskId);
  const movedById = new Map(moves.map((move) => [move.taskId, move.after]));
  const proposed = tasks.flatMap((task) => {
    const assigneeId = task._id === taskId ? assignee : idOf(byId.get(task._id)?.assignee);
    const window = task._id === taskId ? draft : movedById.get(task._id) ?? task;
    return !assigneeId || task.status === "done" ? [] : [{
      taskId: task._id, title: task._id === taskId ? draft.title : task.title, assigneeId, startsAt: window.startsAt, dueAt: window.dueAt,
    }];
  });
  const previous = tasks.flatMap((task) => {
    const assigneeId = idOf(byId.get(task._id)?.assignee);
    return assigneeId ? [{ taskId: task._id, assigneeId, title: task.title, startsAt: task.startsAt, dueAt: task.dueAt }] : [];
  });
  const conflicts = plan.issues.length ? [] : await reviewScheduleConflicts(actorId, projectId, proposed.filter((row) => changedIds.has(row.taskId)), proposed, previous, session);
  const related = tasks.filter((task) => editable.has(task._id)).map((task) => ({
    taskId: task._id, title: task.title, window: movedById.get(task._id) ?? { startsAt: task.startsAt, dueAt: task.dueAt },
  }));
  const flow = chain.map(({ task, level }) => ({
    taskId: task._id, title: task.title, level,
    assigneeId: (task._id === taskId ? assignee : idOf(byId.get(task._id)?.assignee)) || null,
    window: movedById.get(task._id) ?? { startsAt: task.startsAt, dueAt: task.dueAt },
    links: (task.dependencies ?? []).map((link) => ({ ...link, title: link.predecessorId === taskId ? draft.title : byId.get(link.predecessorId)?.title ?? "Công việc làm mốc" })),
  }));
  const preview = {
    ...plan,
    moves,
    overrides,
    editable: related,
    flow,
    conflicts,
    taskId,
    title: draft.title,
    before: { startsAt: original.startsAt, dueAt: original.dueAt },
    after: { startsAt: draft.startsAt, dueAt: draft.dueAt },
  };
  const token = plan.issues.length ? null : createHash("sha256").update(JSON.stringify([
    projectId, actorId, version, preview, draft.dependencies, assignee,
    moves.map(({ taskId: id }) => byId.get(id)?.version),
  ])).digest("hex");
  const response: SchedulePreview = { ...preview, token };
  const linked = (task: typeof draft) => (task.dependencies ?? []).map(({ predecessorId, type, lagMinutes = 0 }) => ({
    predecessorId, type, lagMinutes, title: byId.get(predecessorId)?.title || "Công việc liên kết",
  }));
  const beforeLinks = linked(original);
  const afterLinks = linked(draft);
  const linkKey = (link: typeof beforeLinks[number]) => `${link.predecessorId}:${link.type}:${link.lagMinutes}`;
  const beforeKeys = new Set(beforeLinks.map(linkKey));
  const afterKeys = new Set(afterLinks.map(linkKey));
  return { preview: response, byId, rootChanged, linksAdded: afterLinks.filter((link) => !beforeKeys.has(linkKey(link))),
    linksRemoved: beforeLinks.filter((link) => !afterKeys.has(linkKey(link))) };
}

export async function applyReviewedMoves(
  review: Awaited<ReturnType<typeof reviewTaskSchedule>>,
  access: ProjectAccess,
  actorId: string,
  session: ClientSession,
) {
  const { preview, byId } = review;
  const projectId = access.project.id;
  if (preview.moves.length) {
    const result = await Task.bulkWrite(preview.moves.map(({ taskId, after }) => ({
    updateOne: {
      filter: { _id: byId.get(taskId)!._id, project: projectId, version: byId.get(taskId)!.version, status: "todo" as const },
      update: { $set: { startsAt: new Date(after.startsAt), dueAt: new Date(after.dueAt) }, $inc: { version: 1 } },
    },
    })), { session });
    if (result.matchedCount !== preview.moves.length)
      throw new HttpError(409, "Lịch đã thay đổi. Hãy xem lại tác động trước khi lưu.", "SCHEDULE_STALE");
  }

  if (review.rootChanged || preview.moves.length || review.linksAdded.length || review.linksRemoved.length) {
    await ScheduleRevision.create([{
      project: projectId, actor: actorId, taskTitle: preview.title,
      finishBefore: preview.finishBefore, finishAfter: preview.finishAfter, conflictCount: preview.conflicts.length,
      changes: [{ taskId: preview.taskId, title: preview.title, before: preview.before, after: preview.after, mode: "root" },
        ...preview.moves.map(({ taskId, title, before, after, mode }) => ({ taskId, title, before, after, mode }))],
      linksAdded: review.linksAdded, linksRemoved: review.linksRemoved,
    }], { session });
  }

  for (const move of preview.moves) {
    if (!move.assigneeId) continue;
    await emitNotification({
      recipientIds: [move.assigneeId], projectId, type: "task_rescheduled", entityId: move.taskId,
      title: `Đã đổi lịch công việc: ${move.title}`,
      body: move.cause ? `Lịch được dời theo liên kết ${move.cause.type} với “${move.causeTitle}”.` : "Người quản lý đã điều chỉnh giờ bắt đầu hoặc kết thúc trong kế hoạch.",
      session,
    });
  }
}
