import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import type { Task } from "../types/api.ts";

export type MyTaskFilter = "all" | "open" | "late" | "done";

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
export function taskFilterCounts(tasks: Pick<Task, "status" | "dueAt">[], now = Date.now()): Record<MyTaskFilter, number> {
  const done = tasks.filter((task) => task.status === "done").length;
  const late = tasks.filter((task) => effectiveTaskStatus(task, now) === "overdue").length;
  return { all: tasks.length, open: tasks.length - done, late, done };
}
