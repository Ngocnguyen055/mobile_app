import type { ActivityKind, ActivityRow, CursorPage, WorkLogPage, ProjectEffort } from "../../../shared/projectTracking.ts";
import { api, json } from "./client.ts";
export const getProjectEffort = (id: string, signal: AbortSignal) =>
  api<ProjectEffort>(`/projects/${id}/effort`, { signal });

export function getActivity(projectId: string, before: string | null, kind: ActivityKind | null, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (before) query.set("before", before);
  if (kind) query.set("kind", kind);
  return api<CursorPage<ActivityRow>>(`/projects/${projectId}/activity?${query.toString()}`, { signal });
}

const logPath = (projectId: string, taskId: string) => `/projects/${projectId}/tasks/${taskId}/work-logs`;
export const getWorkLogs = (projectId: string, taskId: string, before: string | null, signal?: AbortSignal) =>
  api<WorkLogPage>(`${logPath(projectId, taskId)}${before ? `?before=${encodeURIComponent(before)}` : ""}`, { signal });
export const postWorkLog = (projectId: string, taskId: string, requestId: string, minutes: number, note: string) =>
  api<{ ok: true }>(logPath(projectId, taskId), json("POST", { requestId, minutes, note }));
export const removeWorkLog = (projectId: string, taskId: string, logId: string) =>
  api<{ ok: true }>(`${logPath(projectId, taskId)}/${logId}`, json("DELETE"));
