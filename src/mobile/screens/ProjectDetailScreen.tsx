import React, { useState } from "react";

import type {
  CalendarEvent,
  Discussion,
  DocumentRow,
  Progress,
  Project,
  Task,
} from "../services/api.ts";
import CalendarPanel from "../components/calendar/CalendarPanel.tsx";
import GroupComposer from "../components/chat/GroupComposer.tsx";
import DiscussionPanel from "../components/discussion/DiscussionPanel.tsx";
import ProjectManagementPanel from "../components/projects/ProjectManagementPanel.tsx";
import ProjectDocuments from "../components/projects/ProjectDocuments.tsx";
import ProjectChatTab from "../components/projects/ProjectChatTab.tsx";
import ProjectOverview from "../components/projects/ProjectOverview.tsx";
import ProjectHierarchyHub from "../components/projects/ProjectHierarchyHub.tsx";
import ProjectProgressTab from "../components/projects/ProjectProgressTab.tsx";
import ProjectResourcesTab from "../components/projects/ProjectResourcesTab.tsx";
import ProjectTasksTab from "../components/projects/ProjectTasksTab.tsx";
import type { useChat } from "../hooks/useChat.ts";
import type { useTasks } from "../hooks/useTasks.ts";
import type { ReminderOffset } from "../services/local.ts";
import { groupTasksByAssignee } from "../utils/taskGroups.ts";
import type { ProjectTab } from "../types/index.ts";
import { canCreateTask } from "../domain/projectPolicy.ts";
import type { ChatMessage } from "../domain/chat.ts";
import { workDraftFromMessage } from "../utils/projectWork.ts";

type TaskController = ReturnType<typeof useTasks>;
type ChatController = ReturnType<typeof useChat>;

type Props = {
  project: Project;
  projects: Project[];
  tab: ProjectTab;
  currentUserId: string;
  events: CalendarEvent[];
  discussions: Discussion[];
  documents: DocumentRow[];
  progress: Progress | null;
  resourceValues: string[];
  resourceConflict: boolean;
  resourceDirty: boolean;
  savingResources: boolean;
  onResetResourceDraft: () => void;
  pendingCalendarEvent: CalendarEvent | null;
  defaultEventReminderOffsets: ReminderOffset[];
  error: string;
  tasksController: TaskController;
  chatController: ChatController;
  runAction: (action: () => Promise<unknown>) => void;
  onClearPendingEvent: () => void;
  onSelectCalendarEvent: (event: CalendarEvent) => void;
  onRequestTaskDeletion: (task: Task) => void;
  onSaveCalendarEvent: React.ComponentProps<
    typeof CalendarPanel
  >["onSaveEvent"];
  onDeleteCalendarEvent: React.ComponentProps<
    typeof CalendarPanel
  >["onDeleteEvent"];
  onProjectChanged: () => Promise<void>;
  onProjectDeleted: () => void;
  onDownloadDocument: (document: DocumentRow) => Promise<void>;
  onOpenProject: (projectId: string) => Promise<unknown>;
  onSelectProjectTab: (tab: ProjectTab) => void;
  onBackFromChat: () => void;
  onResourceValueChange: (index: number, value: string) => void;
  onSaveResources: () => Promise<void>;
  onError: (message: string) => void;
};

export default function ProjectDetailScreen({
  project,
  projects,
  tab,
  currentUserId,
  events,
  discussions,
  documents,
  progress,
  resourceValues,
  resourceConflict,
  resourceDirty,
  savingResources,
  onResetResourceDraft,
  pendingCalendarEvent,
  defaultEventReminderOffsets,
  error,
  tasksController,
  chatController,
  runAction,
  onClearPendingEvent,
  onSelectCalendarEvent,
  onRequestTaskDeletion,
  onSaveCalendarEvent,
  onDeleteCalendarEvent,
  onProjectChanged,
  onProjectDeleted,
  onDownloadDocument,
  onOpenProject,
  onSelectProjectTab,
  onBackFromChat,
  onResourceValueChange,
  onSaveResources,
  onError,
}: Props) {
  const [expandedPeople, setExpandedPeople] = useState<Record<string, boolean>>(
    {},
  );
  const members = project.members.map((member) =>
    typeof member === "string"
      ? { _id: member, name: member, email: "" }
      : member,
  );
  const taskGroups = groupTasksByAssignee(
    tasksController.tasks,
    members,
    currentUserId,
  );
  const hierarchyRoot =
    project.kind === "hierarchical" && !project.parentProject;
  const hierarchyHubTab =
    tab === "overview" || tab === "children" || tab === "members"
      ? tab
      : hierarchyRoot && tab === "progress"
        ? "overview"
      : null;

  if (hierarchyRoot && hierarchyHubTab) {
    return (
      <ProjectHierarchyHub
        project={project}
        currentUserId={currentUserId}
        tab={hierarchyHubTab}
        onLeft={onProjectDeleted}
        onSelectTab={onSelectProjectTab}
        onChanged={onProjectChanged}
        onOpenProject={(projectId) => runAction(() => onOpenProject(projectId))}
        onError={onError}
      />
    );
  }

  if (tab === "overview") {
    return (
      <ProjectOverview
        project={project}
        tasks={tasksController.tasks}
        events={events}
        members={members}
        onOpenDeadline={(event) => {
          onSelectProjectTab("calendar");
          onSelectCalendarEvent(event);
        }}
        onOpenBoard={tasksController.openTaskBoard}
        onOpenTask={(task) => runAction(() => tasksController.openTaskInList(task))}
        onSelectTab={onSelectProjectTab}
      />
    );
  }

  if (tab === "tasks") {
    return (
      <ProjectTasksTab
        project={project}
        tasks={tasksController.tasks}
        groups={taskGroups}
        members={members}
        currentUserId={currentUserId}
        expandedGroups={tasksController.expandedTaskGroups}
        focusedTaskId={tasksController.focusedTaskId}
        taskView={tasksController.taskView}
        workFilter={tasksController.workFilter}
        editor={{
          visible: tasksController.taskEditorVisible,
          saving: tasksController.taskSaving,
          scheduleChanged: tasksController.taskScheduleChanged,
          schedulePreview: tasksController.schedulePreview,
          error,
          editTask: tasksController.editTask,
          title: tasksController.taskTitle,
          description: tasksController.taskDescription,
          estimate: tasksController.taskEstimate,
          startsAt: tasksController.taskStartsAt,
          dueAt: tasksController.taskDue,
          assigneeId: tasksController.taskAssignee,
          dependencies: tasksController.taskDependencies,
        }}
        onBeginTask={tasksController.beginNewTask}
        onViewChange={tasksController.setTaskView}
        onFilterChange={tasksController.setWorkFilter}
        onToggleGroup={(group) =>
          tasksController.setExpandedTaskGroups((current) => ({
            ...current,
            [group.key]: !(current[group.key] ?? group.isCurrentUser),
          }))
        }
        onGroupLayout={tasksController.onGroupLayout}
        onGroupBodyLayout={tasksController.onGroupBodyLayout}
        onTaskLayout={tasksController.onTaskLayout}
        onChangeStatus={(task, status, note) =>
          runAction(() => tasksController.changeStatus(task, status, note))
        }
        onEditTask={tasksController.selectTask}
        onSaveChecklist={tasksController.updateChecklist}
        details={{ priority: tasksController.taskPriority, checklist: tasksController.taskChecklist,
          onPriority: tasksController.setTaskPriority, onChecklist: tasksController.setTaskChecklist }}
        onOpenRelatedTask={(task) => runAction(() => tasksController.openTaskInList(task))}
        onDeleteTask={onRequestTaskDeletion}
        onTaskTitleChange={tasksController.setTaskTitle}
        onTaskDescriptionChange={tasksController.setTaskDescription}
        onTaskEstimateChange={tasksController.setTaskEstimate}
        onSaveWorkloadCapacity={tasksController.saveWorkloadCapacity}
        onTaskStartsAtChange={tasksController.setTaskStartsAt}
        onTaskDueAtChange={tasksController.setTaskDue}
        onTaskAssigneeChange={tasksController.setTaskAssignee}
        onTaskDependenciesChange={tasksController.setTaskDependencies}
        onCloseEditor={tasksController.closeTaskEditor}
        onDismissSchedulePreview={tasksController.dismissSchedulePreview}
        onSaveTask={(action) => runAction(() => tasksController.saveTask(action))}
      />
    );
  }

  if (tab === "calendar") {
    return (
      <CalendarPanel
        tasks={tasksController.tasks}
        events={events}
        projects={projects}
        project={project}
        initialEvent={pendingCalendarEvent}
        defaultReminderOffsets={defaultEventReminderOffsets}
        onSaveEvent={onSaveCalendarEvent}
        onDeleteEvent={onDeleteCalendarEvent}
        onOpenTask={tasksController.selectTask}
        onCreateTask={canCreateTask(project)
          ? (day) => tasksController.beginNewTask(undefined, day)
          : undefined}
        onDeleteTask={onRequestTaskDeletion}
        onInitialEventHandled={onClearPendingEvent}
        onError={onError}
        readOnly={project.archived}
        canManageEvents={project.permissions.manageTasks}
      />
    );
  }

  if (tab === "progress") {
    return (
      <ProjectProgressTab
        projectId={project._id}
        onOpenById={(task) => runAction(async () => {
          const current = task.project === project._id && tasksController.tasks.find(row => row._id === task._id);
          if (current) await tasksController.openTaskInList(current);
          else await tasksController.openTaskFromCalendar(task);
        })}
        progress={progress}
        tasks={tasksController.tasks}
        members={members}
        currentUserId={currentUserId}
        expandedPeople={expandedPeople}
        onTogglePerson={(userId) =>
          setExpandedPeople((current) => ({
            ...current,
            [userId]: !current[userId],
          }))
        }
        onOpenProject={(projectId) => runAction(() => onOpenProject(projectId))}
        onOpenTask={(task) =>
          runAction(() => tasksController.openTaskInList(task))
        }
      />
    );
  }

  if (tab === "chat") {
    const createFromMessage = (message: ChatMessage, channelName: string) =>
      tasksController.beginNewTask(workDraftFromMessage(message, channelName));
    return (
      <ProjectChatTab
        key={project._id}
        projectId={project._id}
        projectName={project.name}
        groups={chatController.groups}
        group={chatController.group}
        members={members}
        currentUserId={currentUserId}
        messages={chatController.messages}
        readOnly={project.archived}
        canManageGroups={project.permissions.manageChannels ?? project.permissions.manageProject}
        canModerate={project.permissions.pinMessages ?? project.permissions.moderate}
        onCreateTaskFromMessage={canCreateTask(project) ? createFromMessage : undefined}
        conversationOpen={chatController.groupConversationOpen}
        onBack={onBackFromChat}
        composer={chatController.group?.members.includes(currentUserId) && !project.archived && !chatController.group.archived && (
          <GroupComposer
            group={chatController.group}
            body={chatController.messageBody}
            uploading={chatController.groupUploading}
            onBodyChange={chatController.setMessageBody}
            onSend={() => runAction(chatController.sendChat)}
            onAttach={() => runAction(chatController.pickAndSendGroupAttachments)}
            onCreateTask={canCreateTask(project) ? () => tasksController.beginNewTask() : undefined}
          />
        )}
        onRefreshGroup={() => runAction(chatController.ensureGroup)}
        onSelectGroup={(group) =>
          runAction(() => chatController.selectProjectGroup(group))
        }
        onCreateGroup={async (name) => { await chatController.createProjectGroup(name); }}
        onDeleteGroup={(group) =>
          runAction(() => chatController.deleteProjectGroup(group))
        }
        onRecallMessage={chatController.confirmRecallMessage}
        onDownloadAttachment={(attachment) =>
          runAction(() => chatController.downloadChatAttachment(attachment))
        }
      />
    );
  }

  if (tab === "documents") return <ProjectDocuments key={project._id} documents={documents} onOpen={(file) => runAction(() => onDownloadDocument(file))} />;
  if (tab === "activity") return <ProjectActivityPanel key={project._id} projectId={project._id} />;

  if (tab === "discussion") {
    return (
      <DiscussionPanel
        key={project._id}
        project={project}
        userId={currentUserId}
        posts={discussions}
        legacyDocuments={documents}
        onChanged={onProjectChanged}
        onDownload={onDownloadDocument}
        onError={onError}
      />
    );
  }

  if (tab === "resources") {
    return (
      <ProjectResourcesTab
        project={project}
        values={resourceValues}
        conflict={resourceConflict}
        dirty={resourceDirty}
        saving={savingResources}
        onReset={onResetResourceDraft}
        onValueChange={onResourceValueChange}
        onSave={() => runAction(onSaveResources)}
      />
    );
  }

  return (
    <ProjectManagementPanel
      key={`${project._id}-${tab}`}
      project={project}
      currentUserId={currentUserId}
      section={tab === "members" ? "members" : "management"}
      onChanged={onProjectChanged}
      onOpenProject={(projectId) => runAction(() => onOpenProject(projectId))}
      onError={onError}
      onDeleted={onProjectDeleted}
    />
  );
}
import ProjectActivityPanel from "../components/projects/ProjectActivityPanel.tsx";
