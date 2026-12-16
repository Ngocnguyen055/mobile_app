import type { TaskWorkflowStatus } from "./taskDependencyProgress.ts";

export const maxWorkLogMinutes = 24 * 60;
export const activityKinds = ["task_created", "task_status", "task_assignment", "task_schedule", "task_deleted", "baseline_captured",
  "permissions_changed", "lead_changed", "capacity_changed", "time_logged", "time_removed"] as const;
export type ActivityKind = typeof activityKinds[number];

type Actor = { _id: string; name: string } | null;
export type CursorPage<T> = { items: T[]; next: string | null };

export type ActivityRow = {
  _id: string;
  kind: ActivityKind;
  actor: Actor;
  createdAt: string;
  taskId?: string;
  title?: string;
  fromStatus?: TaskWorkflowStatus;
  toStatus?: TaskWorkflowStatus;
  assignee?: Actor;
  fromDue?: string | null;
  toDue?: string | null;
  movedCount?: number;
  minutes?: number;
  previousCapacity?: number | null;
  capacity?: number | null;
};

export type WorkLogRow = {
  _id: string;
  actor: Actor;
  minutes: number;
  note: string;
  createdAt: string;
};

export type WorkLogPage = CursorPage<WorkLogRow> & { totalMinutes: number };

export type ProjectEffort = {
  estimatedMinutes: number;
  loggedMinutes: number;
  unestimatedCount: number;
  unestimatedMinutes: number;
  overCount: number;
  over: { _id: string; project: string; title: string; estimatedMinutes: number; loggedMinutes: number }[];
};

export function summarizeEffort(tasks: {
  _id: string; project: string; title: string; estimatedMinutes?: number | null;
}[], minutes: ReadonlyMap<string, number>): ProjectEffort {
  const result: ProjectEffort = {
    estimatedMinutes: 0, loggedMinutes: 0, unestimatedCount: 0, unestimatedMinutes: 0, overCount: 0, over: [],
  };
  for (const task of tasks) {
    const loggedMinutes = minutes.get(task._id) ?? 0;
    result.loggedMinutes += loggedMinutes;
    if (task.estimatedMinutes == null) {
      result.unestimatedCount++;
      result.unestimatedMinutes += loggedMinutes;
      continue;
    }
    result.estimatedMinutes += task.estimatedMinutes;
    if (loggedMinutes > task.estimatedMinutes) {
      result.overCount++;
      result.over.push({ ...task, estimatedMinutes: task.estimatedMinutes, loggedMinutes });
    }
  }
  result.over.sort((a, b) => (b.loggedMinutes - b.estimatedMinutes) - (a.loggedMinutes - a.estimatedMinutes)
    || a._id.localeCompare(b._id));
  result.over = result.over.slice(0, 5);
  return result;
}
