import { groundedAssistantFlow, type ProjectAnswer, type ProjectAnswerExchange } from "../../../shared/projectAnswers.ts";
import type { MemberPermissions, Progress, Project, User } from "../../types/api.ts";
import { API_URL, api, json } from "./client.ts";

export const askDayMate = (
  projectId: string | null, question: string, language: "en" | "vi", history: string[] = [], preferredName?: string,
  context: ProjectAnswerExchange[] = [],
  actionId?: string,
) => api<ProjectAnswer>(projectId ? `/projects/${projectId}/answers` : "/assistant/answers",
  json("POST", { question, language, history, preferredName, context, flow: groundedAssistantFlow, actionId }));

export const listProjects = () => api<Project[]>("/projects");
export const getProject = (projectId: string) =>
  api<Project>(`/projects/${projectId}`);
export const postProject = (name: string, kind: Project["kind"]) =>
  api<Project>("/projects", json("POST", { name, kind }));
export type TrashedProject = Pick<Project, "_id" | "name" | "kind" | "parentProject"> & { deletedAt: string };
export const listTrashedProjects = () => api<TrashedProject[]>("/projects/trash");
export const trashProject = (project: Pick<Project, "_id" | "version">) =>
  api(`/projects/${project._id}`, json("DELETE", { version: project.version }));
export const restoreTrashedProject = (id: string) => api(`/projects/${id}/restore-deleted`, json("PATCH"));
export const getProjectProgress = (projectId: string) =>
  api<Progress>(`/projects/${projectId}/progress`);

export function createChildProject(
  projectId: string,
  input: {
    name: string;
    managerId?: string;
    version: number
  },
) {
  return api<Project>(`/projects/${projectId}/children`, json("POST", input));
}

export function updateProject(
  projectId: string,
  input: {
    name?: string;
    description?: string;
    reviewRequired?: boolean;
    allowCrossProjectLinks?: boolean;
    version: number
  },
) {
  return api<Project>(`/projects/${projectId}`, json("PATCH", input));
}

type Invitation = { _id: string; expiresAt: string; role?: "member" | "manager" };
export type IncomingInvitation = Invitation & {
  project: Pick<Project, "_id" | "name" | "kind" | "parentProject">;
  invitedBy?: Pick<User, "_id" | "name"> | null;
};
export type OutgoingInvitation = Invitation & { recipient: User };

export const searchProjectCandidates = (projectId: string, query: string, signal?: AbortSignal) =>
  api<User[]>(`/projects/${projectId}/member-candidates?q=${encodeURIComponent(query)}`, { signal });
export const addProjectMembers = (projectId: string, userIds: string[]) =>
  api<{ added: number }>(`/projects/${projectId}/members`, json("POST", { userIds }));
export const getProjectInvitations = (projectId: string) =>
  api<OutgoingInvitation[]>(`/projects/${projectId}/invitations`);
export const inviteProjectMember = (projectId: string, userId: string) =>
  api<Invitation>(`/projects/${projectId}/invitations`, json("POST", { userId }));
export function projectInvitationLink(id: string) {
  const host = new URL(API_URL).hostname;
  if (["localhost", "127.0.0.1", "10.0.2.2"].includes(host))
    return `studentplanner://project-invitations/${id}`;
  return `${API_URL.replace(/\/+$/, "")}/join/project/${id}`;
}
export const revokeProjectInvitation = (projectId: string, id: string) =>
  api<{ ok: true }>(`/projects/${projectId}/invitations/${id}`, json("DELETE"));
export const getIncomingInvitations = () => api<IncomingInvitation[]>("/project-invitations");
export const respondToProjectInvitation = (id: string, accept: boolean) =>
  api<{ ok: true; projectId?: string }>(`/project-invitations/${id}/respond`, json("POST", { accept }));

export function removeProjectMember(
  projectId: string,
  userId: string,
  input: {
    version: number;
    reassignTo: string | null;
    replacementManagers: {
      projectId: string;
      userId: string
    }[];
  },
) {
  return api<{ ok: true }>(
    `/projects/${projectId}/members/${userId}`,
    json("DELETE", input),
  );
}

export const updateProjectAccess = (projectId: string, data: {
  version: number;
  leadId?: string | null;
  members: Array<{ userId: string } & Partial<MemberPermissions>>;
}) => api<{ ok: true }>(`/projects/${projectId}/access`, json("PATCH", data));

export function appointProjectManager(projectId: string, userId: string, version: number) {
  return api<Project>(`/projects/${projectId}/manager`, json("PUT", { userId, version }));
}

export function archiveProject(
  projectId: string,
  input: {
    archived: boolean;
    restoreChildren: boolean;
    version: number
  },
) {
  return api<Project>(`/projects/${projectId}/archive`, json("PATCH", input));
}

export function updateProjectResources(
  projectId: string,
  input: Pick<Project, "plannedHours" | "actualHours" | "plannedBudget" | "spentBudget" | "version">,
) {
  return api<Project>(`/projects/${projectId}/resources`, json("PATCH", input));
}
