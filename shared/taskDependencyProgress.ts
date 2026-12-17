export const taskDependencyTypes = ["FS", "SS", "FF", "SF"] as const;
export const taskDependencyBlockedCode = "TASK_DEPENDENCY_BLOCKED";
export type TaskDependencyType = (typeof taskDependencyTypes)[number];
export const taskWorkflowStatuses = ["todo", "doing", "review", "changes", "done"] as const;
export type TaskWorkflowStatus = (typeof taskWorkflowStatuses)[number];

export function nextTaskStatuses(
  status: TaskWorkflowStatus,
  reviewRequired: boolean,
  canReview: boolean,
): readonly TaskWorkflowStatus[] {
  if (status === "review") return canReview ? ["changes", "done"] : [];
  if (status === "changes") return ["doing"];
  if (!reviewRequired) return ["todo", "doing", "done"].filter((next) => next !== status) as TaskWorkflowStatus[];
  if (status === "todo") return ["doing"];
  if (status === "doing") return ["review"];
  return canReview ? ["changes"] : [];
}
export type TaskDependency = {
  predecessorId: string;
  type: TaskDependencyType;
  lagMinutes?: number;
};

export const dependencyMilestones = {
  FS: ["finish", "start"],
  SS: ["start", "start"],
  FF: ["finish", "finish"],
  SF: ["start", "finish"],
} as const;

export const plannedMilestoneFields = { start: "startsAt", finish: "dueAt" } as const;
type Milestone = keyof typeof plannedMilestoneFields;
type Timestamp = Date | string | null;
type ProgressTask = {
  title: string;
  status: TaskWorkflowStatus;
  startsAt?: Timestamp;
  dueAt?: Timestamp;
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  updatedAt?: Timestamp;
};
type TransitionDependency = Omit<TaskDependency, "predecessorId"> & {
  predecessorId: { toString(): string };
};
type ProgressBlock = {
  predecessorId: string;
  type: TaskDependencyType;
  target: Milestone;
  message: string;
  readyAt?: number;
};

const milestoneLabel = { start: "bắt đầu", finish: "hoàn thành" };
const localDateTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function opensTaskMilestone(current: TaskWorkflowStatus, next: TaskWorkflowStatus) {
  return (current === "todo" && next === "doing") || (current !== "done" && next === "done");
}

export function taskProgressBlocks(
  current: TaskWorkflowStatus,
  next: TaskWorkflowStatus,
  dependencies: readonly TransitionDependency[] = [],
  predecessors: ReadonlyMap<string, ProgressTask>,
  now: number,
): ProgressBlock[] {
  if (!opensTaskMilestone(current, next)) return [];
  const blocks: ProgressBlock[] = [];
  for (const dependency of dependencies) {
    const { type, lagMinutes = 0 } = dependency;
    const [source, target] = dependencyMilestones[type];
    if (target === "start" ? current !== "todo" : next !== "done") continue;

    const predecessorId = dependency.predecessorId.toString();
    const predecessor = predecessors.get(predecessorId);
    if (!predecessor) {
      blocks.push({ predecessorId, type, target, message: "Chưa tải được công việc liên kết." });
      continue;
    }

    const reached = predecessor.status === "done" || (source === "start" && predecessor.status !== "todo");
    const planned = predecessor[plannedMilestoneFields[source]];
    const actual = source === "start" ? predecessor.startedAt : predecessor.completedAt;
    if (reached && lagMinutes <= 0) continue;

    // Positive lag counts from progress. Negative lag permits overlap from the planned milestone.
    const anchor = reached ? actual ?? predecessor.updatedAt ?? planned : lagMinutes < 0 ? planned : null;
    const readyAt = anchor ? +new Date(anchor) + lagMinutes * 60_000 : NaN;
    const hasReadyTime = Number.isFinite(+new Date(readyAt));
    if (hasReadyTime && now >= readyAt) continue;

    const waitFor = `Chờ “${predecessor.title}” ${milestoneLabel[source]}`;
    const message = hasReadyTime
      ? `Chờ đến ${localDateTime.format(readyAt)} theo ràng buộc với “${predecessor.title}”.`
      : lagMinutes > 0
        ? `${waitFor}, rồi chờ thêm ${lagMinutes} phút.`
        : `${waitFor}.`;
    blocks.push({ predecessorId, type, target, message, readyAt: hasReadyTime ? readyAt : undefined });
  }
  return blocks;
}

export function describeTaskProgressBlocks(blocks: readonly ProgressBlock[]) {
  return blocks.map(({ type, message }) => `${type} · ${message}`).join("\n");
}
