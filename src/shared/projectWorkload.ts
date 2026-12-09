import type { TaskWorkflowStatus } from "./taskDependencyProgress.ts";

export const maxTaskEstimateMinutes = 60_000;
export const maxWeeklyCapacityMinutes = 7 * 24 * 60;
const dayMs = 86_400_000;
export const workloadWeekMs = 7 * dayMs;
const vietnamOffsetMs = 7 * 3_600_000;
const vietnamDay = (timestamp: number) => Math.floor((timestamp + vietnamOffsetMs) / dayMs);

export function workloadWeekStart(timestamp: number) {
  const day = vietnamDay(timestamp);
  const weekday = new Date(day * dayMs).getUTCDay();
  return (day - (weekday + 6) % 7) * dayMs - vietnamOffsetMs;
}

type WorkloadWindow = { startsAt?: string | null; dueAt?: string | null };
type WorkloadTask = WorkloadWindow & {
  assignee?: string | { _id: string } | null;
  estimatedMinutes?: number | null;
  status: TaskWorkflowStatus;
};

function workloadDays({ startsAt, dueAt }: WorkloadWindow) {
  const start = Date.parse(startsAt ?? "");
  const end = Date.parse(dueAt ?? "");
  if (start < end) return { first: vietnamDay(start), last: vietnamDay(end - 1) };
  const anchor = Number.isFinite(end) ? end : start;
  if (!Number.isFinite(anchor)) return null;
  const day = vietnamDay(anchor);
  return { first: day, last: day };
}

export function lastWorkloadWeek(task: WorkloadWindow) {
  const days = workloadDays(task);
  return days ? workloadWeekStart(days.last * dayMs - vietnamOffsetMs) : null;
}

export type WorkloadTotal = { minutes: number; tasks: number; unestimated: number; unscheduled: number };
export const emptyWorkload: Readonly<WorkloadTotal> = { minutes: 0, tasks: 0, unestimated: 0, unscheduled: 0 };

export function summarizeWorkload(tasks: Iterable<WorkloadTask>, weekStart: number) {
  const totals = new Map<string, WorkloadTotal>();
  const weekFirst = vietnamDay(weekStart);
  for (const task of tasks) {
    const assignee = typeof task.assignee === "string" ? task.assignee : task.assignee?._id;
    if (!assignee || task.status === "done") continue;
    const days = workloadDays(task);
    if (days && (days.last < weekFirst || days.first >= weekFirst + 7)) continue;

    const total = totals.get(assignee) ?? { ...emptyWorkload };
    totals.set(assignee, total);
    if (!days) {
      total.unscheduled += 1;
      continue;
    }
    total.tasks += 1;
    if (task.estimatedMinutes == null) {
      total.unestimated += 1;
      continue;
    }
    // Round cumulative allocations so the minutes across weeks sum to the estimate.
    const daysInTask = days.last - days.first + 1;
    const from = Math.max(weekFirst, days.first) - days.first;
    const to = Math.min(weekFirst + 7, days.last + 1) - days.first;
    total.minutes += Math.round(task.estimatedMinutes * to / daysInTask) - Math.round(task.estimatedMinutes * from / daysInTask);
  }
  return totals;
}
