import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import type { Task } from "../types/api.ts";

export type MyTaskFilter = "all" | "open" | "late" | "done";

/** Number of tasks each "My tasks" filter chip and stat tile shows. */
export function taskFilterCounts(tasks: Pick<Task, "status" | "dueAt">[], now = Date.now()): Record<MyTaskFilter, number> {
  const done = tasks.filter((task) => task.status === "done").length;
  const late = tasks.filter((task) => effectiveTaskStatus(task, now) === "overdue").length;
  return { all: tasks.length, open: tasks.length - done, late, done };
}
