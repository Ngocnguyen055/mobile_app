import { useState } from "react";
import { Linking } from "react-native";
import type { ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import type { AssistantScope } from "../components/projects/DayMateAssistantModal.tsx";
import { getCalendar, getProjectDocuments, getProjectEvents, getProjectTasks, loadProjectChatGroups } from "../services/api.ts";
import type { ProjectTab } from "../types/index.ts";
import type { useAccountNavigation } from "./useAccountNavigation.ts";
import type { useChat } from "./useChat.ts";
import type { useProjectWorkspace } from "./useProjectWorkspace.ts";
import type { useTasks } from "./useTasks.ts";
import type { CalendarEvent } from "../types/api.ts";
import { getAssistantLevel } from "../services/api/assistantAccess.ts";
import { useLanguage } from "../services/language.ts";

export function useDayMateAssistant({ activeProjectId, runAction, onOpenProject, onSelectProjectTab, onOpenCalendarEvent,
  onOpenProjectList, openGuideScreen, workspace, tasks, chat }: {
  activeProjectId: string | null;
  runAction: (action: () => Promise<unknown>) => void;
  onOpenProject: (projectId: string) => Promise<unknown>;
  onSelectProjectTab: (tab: ProjectTab) => void;
  onOpenCalendarEvent: (event: CalendarEvent) => Promise<void>;
  onOpenProjectList: () => void;
  openGuideScreen: ReturnType<typeof useAccountNavigation>["openGuideScreen"];
  workspace: ReturnType<typeof useProjectWorkspace>;
  tasks: ReturnType<typeof useTasks>;
  chat: ReturnType<typeof useChat>;
}) {
  const [scope, setScope] = useState<AssistantScope>(null);
  const { t } = useLanguage();
  const show = (projectId: string | null) => setScope({ projectId });
  const close = () => setScope(null);
  const openProject = async (projectId: string) => {
    if (projectId !== activeProjectId) await onOpenProject(projectId);
  };
  const openSource = (source: ProjectAnswerSource, selectedProject: string | null) => {
    const destination = source.guideDestination;
    if (source.kind === "help" && !destination) return;
    close();
    runAction(async () => {
      if (source.url && /^https?:\/\//iu.test(source.url)) {
        await Linking.openURL(source.url);
        return;
      }
      // Agenda items without a project are personal or imported, even in a project conversation.
      const projectId = source.kind === "event" ? source.projectId
        : (source.kind === "project" ? source.id : source.projectId) || selectedProject;
      if (destination) {
        if (destination.area === "app" && destination.view === "projects") onOpenProjectList();
        else if (destination.area !== "project") openGuideScreen(destination);
        else if (!projectId) onOpenProjectList();
        else {
          await openProject(projectId);
          onSelectProjectTab(destination.tab);
        }
        return;
      }
      const current = !!projectId && activeProjectId === projectId;
      if (source.kind === "event") {
        const events = current ? workspace.events : projectId ? await getProjectEvents(projectId) : (await getCalendar()).events;
        const event = events.find((row) => row._id === source.id);
        if (event) await onOpenCalendarEvent(event);
        else if (projectId) {
          await openProject(projectId);
          onSelectProjectTab("calendar");
        } else openGuideScreen({ area: "app", view: "calendar" });
        return;
      }
      if (!projectId) return;
      await openProject(projectId);
      if (source.kind === "project") onSelectProjectTab(source.projectTab ?? "overview");
      if (source.kind === "task") {
        const rows = current ? tasks.tasks : await getProjectTasks(projectId);
        const task = rows.find((row) => row._id === source.id);
        if (task) await tasks.openTaskInList(task);
        else onSelectProjectTab("tasks");
      }
      if (source.kind === "message") {
        const groups = current ? chat.groups : await loadProjectChatGroups(projectId);
        const channel = groups.find((row) => row.id === source.channelId);
        onSelectProjectTab("chat");
        if (channel) await chat.selectProjectGroup(channel);
      }
      if (source.kind === "file") {
        const rows = current ? workspace.documents : await getProjectDocuments(projectId);
        const file = rows.find((row) => row._id === source.id);
        if (file) await workspace.downloadDocument(file);
        else onSelectProjectTab("documents");
      }
      if (source.kind === "post") onSelectProjectTab("discussion");
    });
  };

  return {
    scope, onScope: show, onClose: close, onSource: openSource,
    onDraft: (draft: { title: string; description: string }, projectId: string) => {
      close();
      runAction(async () => {
        if (await getAssistantLevel() !== "confirm") throw new Error(t("Kiểm tra lại quyền trợ lý trong Cài đặt.", "Review assistant access in Settings."));
        await openProject(projectId);
        tasks.beginNewTask(draft);
      });
    },
  };
}
