import { taskProgressBlocks } from "../../shared/taskDependencyProgress.ts";
import { effectiveTaskStatus, idOf } from "../domain/projectPolicy.ts";
import type { ChatMessage } from "../domain/chat.ts";
import type { Task } from "../types/api.ts";

const dayMs = 24 * 60 * 60_000;

export const projectWorkFilters = [
  ["all", "Tất cả"],
  ["mine", "Của tôi"],
  ["dueSoon", "Sắp đến hạn"],
  ["overdue", "Quá hạn"],
  ["blocked", "Chờ ràng buộc"],
] as const;

export type ProjectWorkFilter = typeof projectWorkFilters[number][0];
export type ProjectTaskView = "board" | "people" | "dependencies";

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
  const title = body.split(/\r?\n/, 1)[0]?.trim() || files[0] || "Công việc từ trao đổi";
  return {
    title: title.slice(0, 120),
    description: [
      `Tin nhắn từ kênh #${channelName}`,
      files.length && `Tệp trong tin nhắn: ${files.join(", ")}`,
      body,
    ].filter(Boolean).join("\n\n").slice(0, 3000),
  };
}
