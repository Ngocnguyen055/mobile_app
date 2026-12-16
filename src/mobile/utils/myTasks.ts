import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import type { Task } from "../types/api.ts";
import { calendarDayBounds, dateKey } from "./calendar.ts";

export type MyTaskFilter = "all" | "open" | "late" | "important" | "done";

export const isImportantTask = (task: Pick<Task, "status" | "priority">) =>
  task.status !== "done" && (task.priority === "high" || task.priority === "urgent");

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

/** Number of tasks each "My tasks" filter chip and stat tile shows. */
export function taskFilterCounts(tasks: Pick<Task, "status" | "dueAt" | "priority">[], now = Date.now()): Record<MyTaskFilter, number> {
  const done = tasks.filter((task) => task.status === "done").length;
  const late = tasks.filter((task) => effectiveTaskStatus(task, now) === "overdue").length;
  return { all: tasks.length, open: tasks.length - done, late, important: tasks.filter(isImportantTask).length, done };
}

export type MyTaskSection = "overdue" | "today" | "tomorrow" | "upcoming" | "noDue" | "done";
export const myTaskSectionOrder: readonly MyTaskSection[] = ["overdue", "today", "tomorrow", "upcoming", "noDue", "done"];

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
