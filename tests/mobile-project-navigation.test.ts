import { describe, expect, it, vi } from "vitest";
import type { Project } from "../src/mobile/types/api.ts";
import type { MainView } from "../src/mobile/types/index.ts";

vi.mock("../src/mobile/services/api.ts", () => ({ ApiError: class extends Error {} }));
vi.mock("../src/mobile/services/local.ts", () => ({ clearAllReminders: vi.fn() }));

import { useAppActions } from "../src/mobile/hooks/useAppActions.ts";
import { useProjectCoordinator } from "../src/mobile/hooks/useProjectCoordinator.ts";

type ActionOptions = Parameters<typeof useAppActions>[0];

function navigation(lastView: "projects" | "project" = "project") {
  const lastProjectsView: ActionOptions["lastProjectsView"] = { current: lastView };
  const projectRef = { current: { _id: "child-project" } as Project | null };
  const loadProjects = vi.fn(async () => undefined);
  const setMainView = vi.fn((view: MainView) => {
    if (view === "project" || view === "projects") lastProjectsView.current = view;
  });
  const setTab = vi.fn();
  const options = {
    lastProjectsView,
    workspaceController: { projectRef },
    projectsController: { loadProjects },
    calendarController: {
      loadCalendar: vi.fn(async () => undefined),
      setPendingCalendarEvent: vi.fn(),
    },
    chatController: { loadDirectConversations: vi.fn(async () => undefined) },
    setMainView,
    setTab,
    setError: vi.fn(),
    setDrawerVisible: vi.fn(),
  } as unknown as ActionOptions;
  return { actions: useAppActions(options), projectRef, loadProjects, setMainView, setTab };
}

describe("Projects tab navigation", () => {
  it.each(["calendar", "messages", "account", "notifications"] as const)(
    "returns from %s to the open project and preserves its section",
    (otherView) => {
      const { actions, loadProjects, setMainView, setTab } = navigation();
      actions.selectProjectTab("progress");
      actions.selectMainView(otherView);
      actions.selectMainView("projects");

      expect(setMainView.mock.calls).toEqual([[otherView], ["project"]]);
      expect(setTab).toHaveBeenCalledExactlyOnceWith("progress");
      expect(loadProjects).not.toHaveBeenCalled();
    },
  );

  it("routes the task shortcut to subprojects when the current project is a program", () => {
    const { actions, projectRef, setTab } = navigation();
    projectRef.current = { _id: "program", kind: "hierarchical", parentProject: null } as Project;

    actions.selectProjectTab("tasks");

    expect(setTab).toHaveBeenCalledExactlyOnceWith("children");
  });

  it("returns to the list after the user explicitly leaves the project", () => {
    const { actions, loadProjects, setMainView } = navigation();
    actions.openProjectList();
    actions.selectMainView("messages");
    actions.selectMainView("projects");

    expect(setMainView.mock.calls).toEqual([["projects"], ["messages"], ["projects"]]);
    expect(loadProjects).toHaveBeenCalledTimes(2);
  });

  it("shows the list when a previously open project is no longer available", () => {
    const { actions, projectRef, loadProjects, setMainView } = navigation();
    projectRef.current = null;
    actions.selectMainView("projects");

    expect(setMainView).toHaveBeenCalledExactlyOnceWith("projects");
    expect(loadProjects).toHaveBeenCalledTimes(1);
  });
});

describe("Opening a project", () => {
  it.each([
    ["independent", null],
    ["hierarchical", null],
    ["hierarchical", "parent-project"],
  ] as const)("opens the overview for a %s project with parent %s", async (kind, parentProject) => {
    const project = { _id: "project", kind, parentProject };
    const onSelectProjectTab = vi.fn();
    const onOpenProjectView = vi.fn();
    const coordinator = useProjectCoordinator({
      workspaceController: {
        loadProjectWorkspace: vi.fn(async () => ({ project, tasks: [], chatGroups: [] })),
      },
      tasksController: { setTasks: vi.fn(), resetTaskWorkspace: vi.fn() },
      chatController: { closeProjectGroupConversation: vi.fn(), setProjectGroups: vi.fn() },
      onSelectProjectTab,
      onOpenProjectView,
    } as unknown as Parameters<typeof useProjectCoordinator>[0]);

    await coordinator.loadProject(project._id);

    expect(onSelectProjectTab).toHaveBeenCalledExactlyOnceWith("overview");
    expect(onOpenProjectView).toHaveBeenCalledOnce();
  });
});
