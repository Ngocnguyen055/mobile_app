import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import type { Task } from "../types/api.ts";
import { calendarDayBounds, dateKey } from "./calendar.ts";

export type MyTaskFilter = "all" | "open" | "late" | "important" | Task["status"];
type FilterableTask = Pick<Task, "status" | "dueAt" | "priority">;

export function matchesMyTaskFilter(task: FilterableTask, filter: MyTaskFilter, now: number) {
  switch (filter) {
    case "all": return true;
    case "open": return task.status !== "done";
    case "late": return effectiveTaskStatus(task, now) === "overdue";
    case "important": return task.status !== "done" && (task.priority === "high" || task.priority === "urgent");
    default: return task.status === filter;
  }
}

type TaskProjectSource = {
  name: string;
  kind: "standalone" | "child" | "group" | "project";
  archived?: boolean;
  groupName?: string;
};

export function taskProjectSource(project: Task["project"]): TaskProjectSource | undefined {
  if (typeof project === "string") return;
  const { name, archived, parentProject } = project;
  const source = { name, archived };
  if (parentProject) {
    const groupName = typeof parentProject === "string" ? undefined : parentProject.name;
    return { ...source, kind: "child", groupName };
  }
  if (isProjectGroup(project)) return { ...source, kind: "group" };
  return { ...source, kind: project.kind === "independent" ? "standalone" : "project" };
}

/** Number of tasks matching each filter. */
export function taskFilterCounts(tasks: readonly FilterableTask[], now = Date.now()): Record<MyTaskFilter, number> {
  const counts = {
    all: tasks.length, open: 0, todo: 0, doing: 0, review: 0, changes: 0, done: 0, late: 0, important: 0,
  } satisfies Record<MyTaskFilter, number>;

  for (const task of tasks) {
    counts[task.status] += 1;
    if (matchesMyTaskFilter(task, "late", now)) counts.late += 1;
    if (matchesMyTaskFilter(task, "important", now)) counts.important += 1;
  }

  counts.open = counts.all - counts.done;
  return counts;
}

type TaskCreation = Pick<Task, "_id" | "createdAt">;

function taskCreationTime(task: TaskCreation) {
  const timestamp = Date.parse(task.createdAt ?? "");
  if (Number.isFinite(timestamp)) return timestamp;
  return /^[\da-f]{24}$/i.test(task._id)
    ? Number.parseInt(task._id.slice(0, 8), 16) * 1000
    : Number.MIN_SAFE_INTEGER;
}

export function compareMyTasksNewestFirst(left: TaskCreation, right: TaskCreation) {
  return taskCreationTime(right) - taskCreationTime(left) || right._id.localeCompare(left._id);
}

export type MyTaskSection = "overdue" | "today" | "tomorrow" | "upcoming" | "noDue" | "done";
export const myTaskSectionOrder: readonly MyTaskSection[] = ["overdue", "today", "tomorrow", "upcoming", "noDue", "done"];

const MY_TASKS_PER_PAGE = 10;

export function myTasksForPage<T>(tasks: readonly T[], requestedPage: number) {
  const pageCount = Math.max(1, Math.ceil(tasks.length / MY_TASKS_PER_PAGE));
  const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
  const start = page * MY_TASKS_PER_PAGE;
  return { page, pageCount, items: tasks.slice(start, start + MY_TASKS_PER_PAGE) };
}

/**
 * Groups "My tasks" rows by when they are due, using the app's Vietnam calendar day.
 * Overdue is derived from data (effectiveTaskStatus), never from a stored status.
 */
export function groupMyTasks<T extends Pick<Task, "status" | "dueAt">>(tasks: readonly T[], now = Date.now()) {
  const today = dateKey(now);
  const tomorrow = dateKey(calendarDayBounds(now).end);
  const groups = new Map<MyTaskSection, T[]>();
  for (const task of tasks) {
    const section: MyTaskSection = task.status === "done" ? "done"
      : effectiveTaskStatus(task, now) === "overdue" ? "overdue"
        : !task.dueAt ? "noDue"
          : dateKey(task.dueAt) <= today ? "today"
            : dateKey(task.dueAt) === tomorrow ? "tomorrow" : "upcoming";
    const group = groups.get(section);
    if (group) group.push(task);
    else groups.set(section, [task]);
  }
  return myTaskSectionOrder.flatMap((section) => groups.has(section) ? [{ section, tasks: groups.get(section)! }] : []);
}
