import type { Task, TaskDependency } from "../../types/api.ts";
import type { ScheduleOverride, SchedulePreview, ScheduleRevisionRow } from "../../../shared/taskSchedule.ts";
import type { ScheduleBaseline } from "../../../shared/scheduleBaseline.ts";
import { api, json } from "./client.ts";
import type { CrossProjectLinks, CrossProjectTask } from "../../../shared/crossProjectLinks.ts";

const crossProjectPath = (projectId: string, taskId: string) => `/projects/${projectId}/tasks/${taskId}/cross-project-links`;
export const getCrossProjectLinks = (projectId: string, taskId: string, signal?: AbortSignal) =>
  api<CrossProjectLinks>(crossProjectPath(projectId, taskId), { signal });
export const searchCrossProjectTasks = (projectId: string, taskId: string, query: string, signal?: AbortSignal) =>
  api<CrossProjectTask[]>(`${crossProjectPath(projectId, taskId)}/candidates?q=${encodeURIComponent(query)}`, { signal });
export const addCrossProjectLink = (projectId: string, taskId: string, source: CrossProjectTask) =>
  api<void>(crossProjectPath(projectId, taskId), json("POST", { sourceProjectId: source.projectId, sourceTaskId: source._id }));
export const removeCrossProjectLink = (projectId: string, taskId: string, linkId: string) =>
  api<void>(`${crossProjectPath(projectId, taskId)}/${linkId}`, json("DELETE"));

export type TaskInput = {
  priority?: Task["priority"];
  checklist?: Task["checklist"];
  title: string;
  description: string;
  assignee: string | null;
  startsAt: string;
  dueAt: string;
  estimatedMinutes?: number | null;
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
    workflowNote?: string;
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
export const getScheduleBaseline = (projectId: string) =>
  api<ScheduleBaseline | null>(`/projects/${projectId}/schedule-baseline`);
export const captureScheduleBaseline = (projectId: string) =>
  api<ScheduleBaseline>(`/projects/${projectId}/schedule-baseline`, json("POST"));
export const putWorkloadCapacity = (projectId: string, memberId: string, minutes: number | null) =>
  api<{ minutes: number | null }>(`/projects/${projectId}/workload-capacity/${memberId}`, json("PUT", { minutes }));
