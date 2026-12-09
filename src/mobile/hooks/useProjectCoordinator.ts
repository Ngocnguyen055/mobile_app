import { calendarProjectId } from "../domain/calendarPolicy.ts";
import type { CalendarEvent, InboxNotification } from "../types/api.ts";
import type { ProjectTab } from "../types/index.ts";
import type { useCalendarEvents } from "./useCalendarEvents.ts";
import type { useChat } from "./useChat.ts";
import type { useProjectWorkspace } from "./useProjectWorkspace.ts";
import type { useProjects } from "./useProjects.ts";
import type { useTasks } from "./useTasks.ts";

type Options = {
  projectsController: ReturnType<typeof useProjects>;
  workspaceController: ReturnType<typeof useProjectWorkspace>;
  calendarController: ReturnType<typeof useCalendarEvents>;
  tasksController: ReturnType<typeof useTasks>;
  chatController: ReturnType<typeof useChat>;
  onOpenProjectView: () => void;
  onOpenPersonalCalendar: () => void;
  onSelectProjectTab: (tab: ProjectTab) => void;
};

export function useProjectCoordinator({
  projectsController,
  workspaceController,
  calendarController,
  tasksController,
  chatController,
  onOpenProjectView,
  onOpenPersonalCalendar,
  onSelectProjectTab,
}: Options) {
  const loadHome = () => Promise.allSettled([
    projectsController.loadProjects(),
    calendarController.loadCalendar(),
  ]);

  const loadWorkspace = async (projectId: string, open = true) => {
    const loaded = await workspaceController.loadProjectWorkspace(projectId);
    tasksController.setTasks(loaded.tasks);
    if (open) chatController.closeProjectGroupConversation();
    chatController.setProjectGroups(loaded.chatGroups);
    if (open) {
      tasksController.resetTaskWorkspace();
      onSelectProjectTab(loaded.project.kind === "hierarchical" && !loaded.project.parentProject ? "overview" : "chat");
      onOpenProjectView();
    }
    return loaded;
  };
  const loadProject = async (projectId: string, open = true) => (await loadWorkspace(projectId, open)).project;

  const projectChanged = async () => {
    if (!workspaceController.projectRef.current) return;
    await Promise.all([
      loadProject(workspaceController.projectRef.current._id, false),
      projectsController.loadProjects(),
      calendarController.loadCalendar(),
    ]);
    await chatController.ensureGroup();
  };

  const openEventFromCalendar = async (event: CalendarEvent) => {
    const projectId = calendarProjectId(event.project);
    if (!projectId) {
      calendarController.setPendingCalendarEvent(event);
      onOpenPersonalCalendar();
      return;
    }
    await loadProject(projectId);
    calendarController.setPendingCalendarEvent(event);
    onSelectProjectTab("calendar");
  };

  const openNotification = async (notification: InboxNotification) => {
    if (!notification.project) return;
    const { project, events, tasks } = await loadWorkspace(notification.project._id);
    if (notification.type === "project_deadline") {
      const milestone = events.find((event) => event._id === notification.entityId && event.kind === "project_deadline");
      calendarController.setPendingCalendarEvent(milestone ?? null);
      onSelectProjectTab("calendar");
      return;
    }
    if (["task_rescheduled", "task_dependency_completed", "task_updated", "task_assigned"].includes(notification.type)) {
      const task = tasks.find((row) => row._id === notification.entityId);
      if (task) {
        await tasksController.openTaskInList(task);
        return;
      }
    }
    const hierarchyRoot = project.kind === "hierarchical" && !project.parentProject;
    onSelectProjectTab(
      notification.type.includes("discussion") ||
        notification.type.includes("comment")
        ? "discussion"
        : notification.type.includes("member")
          ? "members"
          : hierarchyRoot
            ? "overview"
            : "tasks",
    );
  };

  return {
    loadHome,
    loadProject,
    projectChanged,
    openEventFromCalendar,
    openNotification,
  };
}
