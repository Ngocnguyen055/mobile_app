import type { ClientSession, Types } from "mongoose";
import {
  dependencyMilestones,
  describeTaskProgressBlocks,
  opensTaskMilestone,
  plannedMilestoneFields,
  taskDependencyBlockedCode,
  taskProgressBlocks,
  type TaskDependencyType,
  type TaskWorkflowStatus,
} from "../../shared/taskDependencyProgress.ts";
import { Task } from "../models.ts";
import { HttpError } from "../projectAccess.ts";

type Dependency = {
  predecessorId: string | Types.ObjectId;
  type: TaskDependencyType;
  lagMinutes?: number;
};
type TaskSchedule = {
  _id?: string | Types.ObjectId;
  title: string;
  startsAt?: Date | string | null;
  dueAt?: Date | string | null;
  dependencies?: readonly Dependency[];
};
type RecordedProgress = {
  status: TaskWorkflowStatus;
  startedAt?: Date | null;
  completedAt?: Date | null;
  updatedAt?: Date | null;
};

const anchorLabel = { startsAt: "bắt đầu", dueAt: "kết thúc" };
const scheduleDate = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "medium",
});

function validateScheduleEdge(
  predecessor: TaskSchedule,
  successor: TaskSchedule,
  dependency: Dependency,
) {
  const [source, target] = dependencyMilestones[dependency.type];
  const sourceAnchor = plannedMilestoneFields[source];
  const targetAnchor = plannedMilestoneFields[target];
  const sourceTime = predecessor[sourceAnchor];
  const targetTime = successor[targetAnchor];
  if (!sourceTime)
    throw new HttpError(400, `Hãy đặt thời điểm ${anchorLabel[sourceAnchor]} cho “${predecessor.title}” để dùng quan hệ ${dependency.type}.`);
  if (!targetTime)
    throw new HttpError(400, `Hãy đặt thời điểm ${anchorLabel[targetAnchor]} cho “${successor.title}” để dùng quan hệ ${dependency.type}.`);
  const earliest = new Date(+new Date(sourceTime) + (dependency.lagMinutes ?? 0) * 60_000);
  if (!Number.isFinite(+earliest))
    throw new HttpError(400, "Độ lệch đưa thời điểm công việc ra ngoài phạm vi ngày giờ hợp lệ.");
  if (+new Date(targetTime) < +earliest)
    throw new HttpError(400, `“${successor.title}” phải ${anchorLabel[targetAnchor]} từ ${scheduleDate.format(earliest)} trở đi (${dependency.type} với “${predecessor.title}”).`);
}

export async function validateTaskProgress(
  projectId: string,
  current: TaskWorkflowStatus,
  next: TaskWorkflowStatus,
  dependencies: readonly Dependency[] | undefined,
  now: Date,
  session: ClientSession,
) {
  if (!dependencies?.length || !opensTaskMilestone(current, next)) return;
  const predecessors = await Task.find({
    project: projectId,
    _id: { $in: dependencies.map(({ predecessorId }) => predecessorId) },
  }).select("title status startsAt dueAt startedAt completedAt updatedAt").session(session).lean();
  const byId = new Map(predecessors.map((task) => [task._id.toString(), task]));
  const blocks = taskProgressBlocks(current, next, dependencies, byId, +now);
  if (blocks.length)
    throw new HttpError(409, describeTaskProgressBlocks(blocks), taskDependencyBlockedCode);
}

export function recordTaskProgress(
  next: TaskWorkflowStatus | undefined,
  current: RecordedProgress | undefined,
  now: Date,
) {
  const previous = current?.status ?? "todo";
  if (!next || next === previous) {
    if (!current?.updatedAt || previous === "todo") return {};
    return {
      ...(!current.startedAt && { startedAt: current.updatedAt }),
      ...(previous === "done" && !current.completedAt && { completedAt: current.updatedAt }),
    };
  }
  if (next === "todo") return { startedAt: null, completedAt: null };
  return {
    startedAt: previous === "todo" ? now : current?.startedAt ?? current?.updatedAt ?? now,
    completedAt: next === "done" ? now : null,
  };
}

export async function validateTaskSchedule(
  projectId: string,
  draft: TaskSchedule,
  session: ClientSession,
) {
  const draftId = draft._id?.toString();
  const proposed = draft.dependencies ?? [];
  const tasks = await Task.find({
    project: projectId,
    ...(draftId && !proposed.length ? { "dependencies.predecessorId": draftId } : {}),
  })
    .select("title startsAt dueAt dependencies")
    .session(session)
    .lean();
  const byId = new Map(tasks.map((task) => [task._id.toString(), task]));
  const predecessorIds = new Set<string>();
  for (const dependency of proposed) {
    const id = dependency.predecessorId.toString();
    if (id === draftId)
      throw new HttpError(400, "Công việc không thể phụ thuộc vào chính nó.");
    if (predecessorIds.has(id))
      throw new HttpError(400, "Mỗi công việc tiền nhiệm chỉ được chọn một lần.");
    if (!byId.has(id))
      throw new HttpError(400, "Công việc tiền nhiệm phải tồn tại trong cùng dự án.");
    predecessorIds.add(id);
  }

  if (draftId) {
    const pending = [...predecessorIds];
    const visited = new Set<string>();
    while (pending.length) {
      const id = pending.pop()!;
      if (id === draftId)
        throw new HttpError(400, "Quan hệ này tạo vòng lặp giữa các công việc.");
      if (visited.has(id)) continue;
      visited.add(id);
      for (const dependency of byId.get(id)?.dependencies ?? [])
        pending.push(dependency.predecessorId.toString());
    }
  }

  for (const dependency of proposed)
    validateScheduleEdge(byId.get(dependency.predecessorId.toString())!, draft, dependency);

  if (!draftId) return;
  for (const task of tasks) {
    for (const dependency of task.dependencies ?? []) {
      if (dependency.predecessorId.toString() === draftId)
        validateScheduleEdge(draft, task, dependency);
    }
  }
}
