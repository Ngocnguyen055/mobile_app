import {
  dependencyMilestones,
  plannedMilestoneFields,
  type TaskDependency,
  type TaskWorkflowStatus,
} from "./taskDependencyProgress.ts";

export type ScheduleWindow = { startsAt?: string | null; dueAt?: string | null };
export type ScheduleOverride = { taskId: string; startsAt: string; dueAt: string };
export type ScheduleTask = ScheduleWindow & {
  _id: string;
  title: string;
  status: TaskWorkflowStatus;
  dependencies?: readonly TaskDependency[];
};

export type ScheduleMove = {
  taskId: string;
  title: string;
  before: ScheduleWindow;
  after: { startsAt: string; dueAt: string };
  delayMs: number;
  mode: "automatic" | "manual";
  cause?: TaskDependency;
};

export type ScheduleIssue = { taskId: string; title: string; message: string; earliestAt?: string };
export type ScheduleConflict = {
  taskId: string;
  title: string;
  assigneeId: string;
  otherTaskId: string;
  otherTitle: string;
  otherProject?: string;
  startsAt: string;
  dueAt: string;
  planned: { startsAt: string; dueAt: string };
  otherPlanned: { startsAt: string; dueAt: string };
};
export type ScheduleFlowNode = {
  taskId: string;
  title: string;
  level: number;
  assigneeId: string | null;
  window: ScheduleWindow;
  links: (TaskDependency & { title: string })[];
};
export type ScheduleRevisionRow = {
  _id: string;
  actor: { name: string } | null;
  createdAt: string;
  taskTitle: string;
  finishBefore?: string | null;
  finishAfter?: string | null;
  changes: { taskId: string; title: string; before: ScheduleWindow; after: ScheduleWindow; mode: "root" | ScheduleMove["mode"] }[];
  linksAdded: (TaskDependency & { title: string })[];
  linksRemoved: (TaskDependency & { title: string })[];
  conflictCount: number;
};

export type SchedulePreview = {
  taskId: string;
  title: string;
  before: ScheduleWindow;
  after: ScheduleWindow;
  moves: (ScheduleMove & { assigneeId: string | null; causeTitle?: string })[];
  editable: { taskId: string; title: string; window: ScheduleWindow }[];
  flow: ScheduleFlowNode[];
  overrides: ScheduleOverride[];
  conflicts: ScheduleConflict[];
  issues: ScheduleIssue[];
  finishBefore: string | null;
  finishAfter: string | null;
  token: string | null;
};

const time = (value?: string | null) => value ? Date.parse(value) : NaN;
const iso = (value: number) => new Date(value).toISOString();

export type AssigneeWindow = ScheduleWindow & {
  taskId: string;
  title: string;
  assigneeId: string;
  projectName?: string;
};

export function findScheduleConflicts(changed: readonly AssigneeWindow[], proposed: readonly AssigneeWindow[], previous: readonly AssigneeWindow[] = []) {
  const original = new Map(previous.map((task) => [task.taskId, task]));
  const byAssignee = new Map<string, AssigneeWindow[]>();
  for (const task of proposed) {
    const rows = byAssignee.get(task.assigneeId);
    if (rows) rows.push(task);
    else byAssignee.set(task.assigneeId, [task]);
  }
  const conflicts: ScheduleConflict[] = [];
  const pairs = new Set<string>();
  for (const task of changed) {
    for (const other of byAssignee.get(task.assigneeId) ?? []) {
      if (task.taskId === other.taskId) continue;
      const start = Math.max(time(task.startsAt), time(other.startsAt));
      const end = Math.min(time(task.dueAt), time(other.dueAt));
      if (!(start < end)) continue;
      const oldTask = original.get(task.taskId);
      const oldOther = original.get(other.taskId);
      if (oldTask?.assigneeId === task.assigneeId && oldOther?.assigneeId === task.assigneeId &&
        Math.max(time(oldTask.startsAt), time(oldOther.startsAt)) <= start &&
        Math.min(time(oldTask.dueAt), time(oldOther.dueAt)) >= end) continue;
      const key = [task.taskId, other.taskId].sort().join(":");
      if (pairs.has(key)) continue;
      pairs.add(key);
      conflicts.push({ taskId: task.taskId, title: task.title, assigneeId: task.assigneeId, otherTaskId: other.taskId,
        otherTitle: other.title, otherProject: other.projectName, startsAt: iso(start), dueAt: iso(end),
        planned: { startsAt: task.startsAt!, dueAt: task.dueAt! }, otherPlanned: { startsAt: other.startsAt!, dueAt: other.dueAt! } });
    }
  }
  return conflicts;
}

function taskGraph(tasks: readonly ScheduleTask[]) {
  const byId = new Map(tasks.map((task) => [task._id, task]));
  const outgoing = new Map<string, { task: ScheduleTask; link: TaskDependency }[]>();
  const incomingCounts = new Map<string, number>();
  for (const task of tasks) {
    const incoming = (task.dependencies ?? []).filter(({ predecessorId }) => byId.has(predecessorId));
    incomingCounts.set(task._id, incoming.length);
    for (const link of incoming) {
      const next = outgoing.get(link.predecessorId);
      if (next) next.push({ task, link });
      else outgoing.set(link.predecessorId, [{ task, link }]);
    }
  }
  const order = tasks.filter((task) => incomingCounts.get(task._id) === 0);
  for (let index = 0; index < order.length; index++) {
    for (const { task: successor } of outgoing.get(order[index]._id) ?? []) {
      const remaining = (incomingCounts.get(successor._id) ?? 0) - 1;
      incomingCounts.set(successor._id, remaining);
      if (!remaining) order.push(successor);
    }
  }
  return { byId, outgoing, order, incomingCounts };
}

function projectFinish(tasks: Iterable<ScheduleWindow>) {
  let finish = -Infinity;
  for (const task of tasks) {
    const due = time(task.dueAt);
    if (Number.isFinite(due)) finish = Math.max(finish, due);
  }
  return finish;
}

export function planScheduleChange(
  tasks: readonly ScheduleTask[],
  draft: ScheduleTask,
  canMove: (taskId: string) => boolean,
  overrides: readonly ScheduleOverride[] = [],
) {
  const proposed = tasks.map((task) => task._id === draft._id ? draft : task);
  const { byId, outgoing, order, incomingCounts } = taskGraph(proposed);
  const distance = new Map([[draft._id, 0]]);
  for (const [id, level] of distance) {
    for (const { task } of outgoing.get(id) ?? []) {
      if (!distance.has(task._id)) distance.set(task._id, level + 1);
    }
  }
  const levels = new Map(distance);
  for (const task of order) {
    const level = levels.get(task._id);
    if (level === undefined) continue;
    for (const { task: next } of outgoing.get(task._id) ?? [])
      levels.set(next._id, Math.max(levels.get(next._id) ?? 0, level + 1));
  }
  const issues: ScheduleIssue[] = [];
  const moves: ScheduleMove[] = [];
  const report = (task: ScheduleTask, message: string, earliestAt?: string) => issues.push({ taskId: task._id, title: task.title, message, earliestAt });
  const editable = new Set([...levels.keys()].filter((id) => id !== draft._id && byId.get(id)?.status === "todo" && canMove(id)));
  const manual = new Map<string, ScheduleOverride>();
  for (const override of overrides) {
    const existing = byId.get(override.taskId);
    if (!existing || !levels.has(override.taskId) || override.taskId === draft._id) {
      report(draft, "Một mốc sửa tay không còn thuộc chuỗi phụ thuộc. Hãy bỏ các mốc sửa tay và tính lại.");
    } else if (!editable.has(override.taskId)) {
      report(existing, existing.status === "todo" ? "Bạn không có quyền đổi lịch công việc này." : "Công việc đã bắt đầu hoặc hoàn thành.");
    } else {
      manual.set(override.taskId, override);
    }
  }
  for (const id of levels.keys()) {
    if (incomingCounts.get(id)) report(byId.get(id)!, "Có vòng lặp trong chuỗi ràng buộc. Hãy kiểm tra các liên kết trước khi đổi lịch.");
  }

  for (const original of order) {
    if (!levels.has(original._id)) continue;
    const chosen = manual.get(original._id);
    const task = chosen ? { ...original, startsAt: chosen.startsAt, dueAt: chosen.dueAt } : original;
    if (chosen) {
      if (!(time(chosen.startsAt) < time(chosen.dueAt))) {
        report(task, "Thời gian kết thúc phải sau thời gian bắt đầu.");
      } else {
        byId.set(task._id, task);
      }
      if (original.startsAt !== chosen.startsAt || original.dueAt !== chosen.dueAt) {
        moves.push({ taskId: task._id, title: task.title, before: { startsAt: original.startsAt, dueAt: original.dueAt },
          after: { startsAt: chosen.startsAt, dueAt: chosen.dueAt }, delayMs: original.startsAt ? time(chosen.startsAt) - time(original.startsAt) : 0, mode: "manual" });
      }
    }
    let delayMs = 0;
    let cause: TaskDependency | undefined;
    const seen = new Set<string>();
    for (const dependency of task.dependencies ?? []) {
      const { predecessorId, type, lagMinutes = 0 } = dependency;
      const predecessor = byId.get(predecessorId);
      if (!predecessor || seen.has(predecessorId)) {
        report(task, `Liên kết ${type} bị trùng hoặc thiếu công việc làm mốc.`);
        continue;
      }
      seen.add(predecessorId);
      const [source, target] = dependencyMilestones[type];
      const earliest = time(predecessor[plannedMilestoneFields[source]]) + lagMinutes * 60_000;
      const actual = time(task[plannedMilestoneFields[target]]);
      if (!Number.isFinite(+new Date(earliest)) || !Number.isFinite(actual)) {
        report(task, `Cần mốc ${target === "start" ? "bắt đầu" : "kết thúc"} và mốc tương ứng của “${predecessor.title}” để tính liên kết ${type}.`);
      } else if (earliest - actual > delayMs) {
        delayMs = earliest - actual;
        cause = dependency;
      }
    }
    if (!cause) continue;
    if (task._id === draft._id || chosen) {
      const target = dependencyMilestones[cause.type][1];
      const earliestAt = iso(time(task[plannedMilestoneFields[target]]) + delayMs);
      report(task, `Mốc ${target === "start" ? "bắt đầu" : "kết thúc"} phải lùi thêm theo liên kết ${cause.type} với “${byId.get(cause.predecessorId)!.title}”.`, earliestAt);
      continue;
    }
    if (!editable.has(task._id)) {
      report(task, task.status !== "todo" ? "Công việc đã bắt đầu hoặc hoàn thành. Hãy xem lại lịch thủ công." : "Bạn không có quyền đổi lịch công việc này.");
      continue;
    }
    const startsAt = time(task.startsAt);
    const dueAt = time(task.dueAt);
    if (!(startsAt < dueAt) || !Number.isFinite(+new Date(dueAt + delayMs))) {
      report(task, "Cần đủ ngày giờ bắt đầu và kết thúc hợp lệ để giữ nguyên thời lượng.");
      continue;
    }
    const after = { startsAt: iso(startsAt + delayMs), dueAt: iso(dueAt + delayMs) };
    const before = { startsAt: task.startsAt, dueAt: task.dueAt };
    byId.set(task._id, { ...task, ...after });
    moves.push({ taskId: task._id, title: task.title, before, after, delayMs, cause, mode: "automatic" });
  }

  const before = projectFinish(tasks);
  const after = projectFinish(byId.values());
  const chain = [...levels].map(([id, level]) => ({ task: byId.get(id)!, level })).sort((a, b) => a.level - b.level);
  return { issues, moves, editable, chain, finishBefore: Number.isFinite(before) ? iso(before) : null, finishAfter: Number.isFinite(after) ? iso(after) : null };
}

/** Latest starts with the current project finish fixed. All four link types constrain starts in elapsed time. */
export function analyzeProjectSchedule(tasks: readonly ScheduleTask[]) {
  const { byId, order, outgoing } = taskGraph(tasks);
  const finish = projectFinish(tasks);
  const windows = new Map<string, { start: number; end: number }>();
  for (const task of tasks) {
    const start = time(task.startsAt);
    const end = time(task.dueAt);
    if (start < end) windows.set(task._id, { start, end });
  }
  const latest = new Map<string, number>();
  for (const task of [...order].reverse()) {
    const window = windows.get(task._id);
    if (!window || task.dependencies?.some(({ predecessorId }) => !byId.has(predecessorId))) continue;
    let limit = finish - (window.end - window.start);
    for (const { task: next, link } of outgoing.get(task._id) ?? []) {
      const nextWindow = windows.get(next._id);
      const nextLimit = latest.get(next._id);
      if (!nextWindow || nextLimit === undefined) {
        limit = NaN;
        break;
      }
      const [source, target] = dependencyMilestones[link.type];
      const sourceOffset = source === "finish" ? window.end - window.start : 0;
      const targetOffset = target === "finish" ? nextWindow.end - nextWindow.start : 0;
      limit = Math.min(limit, nextLimit + targetOffset - sourceOffset - (link.lagMinutes ?? 0) * 60_000);
    }
    if (Number.isFinite(limit)) latest.set(task._id, limit);
  }
  const rows = tasks.flatMap((task) => {
    const window = windows.get(task._id);
    if (!window) return [];
    const limit = latest.get(task._id);
    return [{ task, ...window, slack: limit === undefined ? null : limit - window.start }];
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  return { rows, finish, undated: tasks.length - rows.length };
}
