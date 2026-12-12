import type { Dispatch, RefObject, SetStateAction } from "react";

import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { ApiError } from "../services/api.ts";
import { clearAllReminders } from "../services/local.ts";
import type { MainView, ProjectTab } from "../types/index.ts";
import type { useCalendarEvents } from "./useCalendarEvents.ts";
import type { useChat } from "./useChat.ts";
import type { useProjectWorkspace } from "./useProjectWorkspace.ts";
import type { useProjects } from "./useProjects.ts";
import type { useReminders } from "./useReminders.ts";
import type { useTasks } from "./useTasks.ts";
import { errorMessage } from "../utils/errors.ts";

type Options = {
  projectsController: ReturnType<typeof useProjects>;
  workspaceController: ReturnType<typeof useProjectWorkspace>;
  calendarController: ReturnType<typeof useCalendarEvents>;
  reminderController: ReturnType<typeof useReminders>;
  tasksController: ReturnType<typeof useTasks>;
  chatController: ReturnType<typeof useChat>;
  lastProjectsView: RefObject<"projects" | "project">;
  clearAuth: () => Promise<void>;
  setError: (message: string) => void;
  setMainView: (view: MainView) => void;
  setTab: Dispatch<SetStateAction<ProjectTab>>;
  setDrawerVisible: Dispatch<SetStateAction<boolean>>;
};

export function useAppActions({
  projectsController,
  workspaceController,
  calendarController,
  reminderController,
  tasksController,
  chatController,
  lastProjectsView,
  clearAuth,
  setError,
  setMainView,
  setTab,
  setDrawerVisible,
}: Options) {
  const run = async (action: () => Promise<unknown>) => {
    setError("");
    try {
      await action();
    } catch (caught) {
      const currentProjectPath = workspaceController.projectRef.current
        ? `/projects/${workspaceController.projectRef.current._id}`
        : "";
      if (
        caught instanceof ApiError &&
        currentProjectPath &&
        ((caught.status === 403 &&
          caught.message === "project access denied") ||
          (caught.status === 404 && caught.path === currentProjectPath))
      ) {
        workspaceController.resetProjectWorkspace();
        chatController.setGroup(null);
        tasksController.setTasks([]);
        setDrawerVisible(false);
        setMainView("projects");
        void projectsController.loadProjects().catch(() => undefined);
      }
      setError(errorMessage(caught));
    }
  };

  const logout = async () => {
    chatController.resetChatState();
    workspaceController.resetProjectWorkspace();
    reminderController.resetReminders();
    try {
      await clearAllReminders();
    } catch {
      /* Logout must still clear the local session. */
    }
    await clearAuth();
    projectsController.resetProjects();
    calendarController.resetCalendar();
    tasksController.resetTaskWorkspace();
    setMainView("calendar");
  };

  const openProjectList = () => {
    setError("");
    setDrawerVisible(false);
    calendarController.setPendingCalendarEvent(null);
    setMainView("projects");
    void projectsController.loadProjects().catch(() => undefined);
  };

  const selectMainView = (view: MainView) => {
    setError("");
    if (view === "projects") {
      if (lastProjectsView.current === "project" && workspaceController.projectRef.current) {
        setMainView("project");
      } else {
        openProjectList();
      }
      return;
    }

    setMainView(view);
    if (view === "calendar") void calendarController.loadCalendar().catch(() => undefined);
    if (view === "messages") void run(chatController.loadDirectConversations);
  };

  const selectProjectTab = (nextTab: ProjectTab) => {
    calendarController.setPendingCalendarEvent(null);
    const project = workspaceController.projectRef.current;
    setTab(nextTab === "tasks" && project && isProjectGroup(project) ? "children" : nextTab);
    setDrawerVisible(false);
    if (nextTab === "chat") void run(chatController.ensureGroup);
  };

  return { run, logout, selectMainView, openProjectList, selectProjectTab };
}
