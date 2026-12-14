import { uiCopy } from "../services/language.ts";
import { taskProgressBlocks } from "../../shared/taskDependencyProgress.ts";
import { effectiveTaskStatus, idOf } from "../domain/projectPolicy.ts";
import type { ChatMessage } from "../domain/chat.ts";
import type { Task } from "../types/api.ts";
import { compareTasksForDisplay } from "./taskGroups.ts";

const dayMs = 24 * 60 * 60_000;

export const projectWorkFilters = [
  ["all", "Tất cả"],
  ["mine", "Của tôi"],
  ["dueSoon", "Sắp đến hạn"],
  ["overdue", "Quá hạn"],
  ["blocked", "Chờ ràng buộc"],
] as const;

export type ProjectWorkFilter = typeof projectWorkFilters[number][0];
export type ProjectTaskView = "list" | "board" | "people" | "timeline" | "dependencies" | "history" | "workload";

const taskListOrder = ["doing", "todo", "review", "changes", "done"] as const satisfies readonly Task["status"][];

export function groupProjectTasksByStatus(tasks: readonly Task[]) {
  const groups = new Map<Task["status"], Task[]>();
  for (const task of [...tasks].sort(compareTasksForDisplay)) {
    const group = groups.get(task.status);
    if (group) group.push(task);
    else groups.set(task.status, [task]);
  }
  return taskListOrder.flatMap((status) => {
    const rows = groups.get(status);
    return rows ? [{ status, tasks: rows }] : [];
  });
}

/** Views listed under the project's "Kế hoạch" tab; the rest belong to "Công việc". */
export const planTaskViews = ["timeline", "dependencies", "history", "workload"] as const satisfies readonly ProjectTaskView[];
export const isPlanTaskView = (view: ProjectTaskView) => (planTaskViews as readonly ProjectTaskView[]).includes(view);

export function projectTaskInfo(task: Task, allTasks: ReadonlyMap<string, Task>, now: number) {
  const done = task.status === "done";
  const deadline = task.dueAt ? Date.parse(task.dueAt) : Infinity;
  const next = task.status === "todo" ? "doing" : "done";
  return {
    task,
    done,
    overdue: effectiveTaskStatus(task, now) === "overdue",
    dueSoon: !done && deadline >= now && deadline <= now + dayMs,
    blocked: !done && taskProgressBlocks(task.status, next, task.dependencies, allTasks, now).length > 0,
  };
}

export function filterProjectWork(
  tasks: Task[],
  allTasks: ReadonlyMap<string, Task>,
  filter: ProjectWorkFilter,
  userId: string,
  now: number,
) {
  if (filter === "all") return tasks;
  if (filter === "mine") return tasks.filter((task) => idOf(task.assignee) === userId);
  return tasks.filter((task) => projectTaskInfo(task, allTasks, now)[filter]);
}

export function workDraftFromMessage(message: Pick<ChatMessage, "body" | "attachments">, channelName: string) {
  const body = message.body.trim();
  const files = message.attachments?.map((file) => file.name) ?? [];
  const title = body.split(/\r?\n/, 1)[0]?.trim() || files[0] || uiCopy("Công việc từ trao đổi");
  return {
    title: title.slice(0, 120),
    description: [
      uiCopy("Tin nhắn từ kênh #{0}", channelName),
      files.length && uiCopy("Tệp trong tin nhắn: {0}", files.join(", ")),
      body,
    ].filter(Boolean).join("\n\n").slice(0, 3000),
  };
}
