import type { Task, TaskDependency } from "../../types/api.ts";
import type { ScheduleOverride, SchedulePreview, ScheduleRevisionRow } from "../../../shared/taskSchedule.ts";
import { api, json } from "./client.ts";

export type TaskInput = {
  title: string;
  description: string;
  assignee: string | null;
  startsAt: string;
  dueAt: string;
  dependencies?: TaskDependency[];
};

export const getProjectTasks = (projectId: string) =>
  api<Task[]>(`/projects/${projectId}/tasks`);
export const getMyTasks = () => api<Task[]>("/my-tasks");
export const postTask = (projectId: string, input: TaskInput) =>
  api<Task>(`/projects/${projectId}/tasks`, json("POST", input));
export const patchTask = (
  projectId: string,
  taskId: string,
  input: Partial<TaskInput> & {
    version: number;
    status?: Task["status"];
    scheduleToken?: string;
    overrides?: ScheduleOverride[];
    acceptScheduleConflicts?: boolean;
  },
) => api<Task>(`/projects/${projectId}/tasks/${taskId}`, json("PATCH", input));
export const previewTaskSchedule = (projectId: string, taskId: string, input: Partial<TaskInput> & { version: number; overrides?: ScheduleOverride[] }) =>
  api<SchedulePreview>(`/projects/${projectId}/tasks/${taskId}/schedule-preview`, json("POST", input));
export const getScheduleHistory = (projectId: string, before: string | null) =>
  api<{ items: ScheduleRevisionRow[]; next: string | null }>(`/projects/${projectId}/schedule-history${before ? `?before=${encodeURIComponent(before)}` : ""}`);
export const removeTask = (projectId: string, taskId: string) =>
  api<{ ok: true }>(`/projects/${projectId}/tasks/${taskId}`, json("DELETE"));
