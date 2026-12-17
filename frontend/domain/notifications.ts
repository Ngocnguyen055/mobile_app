import type { IconName } from "../components/ui/Icon.tsx";
import { uiCopy, uiSystemCopy } from "../services/language.ts";
import type { InboxNotification } from "../types/api.ts";

/**
 * Pure rules for the notification inbox: how each notification looks and how
 * read state changes. No React and no network here, so it is easy to test.
 */

export type NotificationTone = "member" | "task" | "deadline" | "discussion" | "project" | "default";
export type NotificationVisual = { icon: IconName; tone: NotificationTone };

const visualByType: Record<string, NotificationVisual> = {
  project_member_left: { icon: "user-minus", tone: "member" },
  project_member_added: { icon: "user-plus", tone: "member" },
  manager_appointed: { icon: "star", tone: "member" },
  task_deadline: { icon: "clock", tone: "deadline" },
  project_deadline: { icon: "clock", tone: "deadline" },
  task_dependency_completed: { icon: "check-circle", tone: "task" },
  task_updated: { icon: "edit-3", tone: "task" },
  task_assigned: { icon: "check-square", tone: "task" },
  task_rescheduled: { icon: "calendar", tone: "task" },
};

/** Icon and colour group for a notification type. Unknown types fall back by prefix. */
export function notificationVisual(type: string): NotificationVisual {
  const exact = visualByType[type];
  if (exact) return exact;
  if (type.includes("discussion") || type.includes("comment")) return { icon: "message-square", tone: "discussion" };
  if (type.startsWith("project_")) return { icon: "folder", tone: "project" };
  return { icon: "bell", tone: "default" };
}

export type ProjectContextTone = "parent" | "child" | "independent" | "default";
export type ProjectContext = { label: string; tone: ProjectContextTone; parentName: string };

/** Which kind of project a notification belongs to, and its parent's name for subprojects. */
export function notificationProjectContext(project: InboxNotification["project"]): ProjectContext {
  if (project?.parentProject) {
    const parentName = typeof project.parentProject === "object" ? project.parentProject.name : "";
    return { label: uiCopy("Dự án con"), tone: "child", parentName };
  }
  if (project?.kind === "hierarchical") return { label: uiCopy("Dự án tổng"), tone: "parent", parentName: "" };
  if (project?.kind === "independent") return { label: uiCopy("Dự án"), tone: "independent", parentName: "" };
  return { label: uiCopy("Dự án"), tone: "default", parentName: "" };
}

/** Title to show. "Added to project" is rebuilt so it names the project kind; others come from the server. */
export function notificationDisplayTitle(item: InboxNotification, context: ProjectContext) {
  if (item.type !== "project_member_added" || !item.project) return uiSystemCopy(item.title);
  return uiCopy("Bạn được thêm vào {0} {1}", context.label.toLocaleLowerCase("vi"), item.project.name);
}

/** Task status badge for "task updated" notifications; prefers the status at the time of the change. */
export function notificationTaskStatus(item: InboxNotification) {
  return item.type === "task_updated" ? item.taskStatus ?? item.currentTaskStatus : undefined;
}

export const isUnread = (item: InboxNotification) => !item.readAt;

export function markNotificationRead(items: InboxNotification[], id: string, readAt: string) {
  return items.map((item) => item._id === id ? { ...item, readAt } : item);
}

export function markAllNotificationsRead(items: InboxNotification[], readAt: string) {
  return items.map((item) => item.readAt ? item : { ...item, readAt });
}
