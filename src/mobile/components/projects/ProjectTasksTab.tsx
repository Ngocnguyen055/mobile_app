import React, { memo, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { SchedulePreview } from "../../../shared/taskSchedule.ts";

import type { Project, Task, User } from "../../services/api.ts";
import { canCreateTask } from "../../domain/projectPolicy.ts";
import type { TaskDependencyDraft } from "../../domain/taskDependencies.ts";
import type { TaskScheduleAction } from "../../domain/taskSchedule.ts";
import { styles } from "../../styles/app.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import { filterProjectWork, projectWorkFilters, type ProjectTaskView, type ProjectWorkFilter } from "../../utils/projectWork.ts";
import type { TaskAssigneeGroup } from "../../utils/taskGroups.ts";
import TaskEditor from "../tasks/TaskEditor.tsx";
import TaskGroup from "../tasks/TaskGroup.tsx";
import ProjectTaskBoard from "./ProjectTaskBoard.tsx";
import ProjectDependencyPanel from "./ProjectDependencyPanel.tsx";
import Icon from "../ui/Icon.tsx";

type ProjectTasksTabProps = {
  project: Project;
  tasks: Task[];
  groups: TaskAssigneeGroup[];
  members: User[];
  currentUserId: string;
  expandedGroups: Record<string, boolean>;
  focusedTaskId: string;
  taskView: ProjectTaskView;
  workFilter: ProjectWorkFilter;
  editor: {
    visible: boolean;
    saving: boolean;
    error: string;
    scheduleChanged: boolean;
    schedulePreview: SchedulePreview | null;
    editTask: Task | null;
    title: string;
    description: string;
    startsAt: string;
    dueAt: string;
    assigneeId: string;
    dependencies: TaskDependencyDraft[];
  };
  onBeginTask: () => void;
  onViewChange: (mode: ProjectTaskView) => void;
  onFilterChange: (filter: ProjectWorkFilter) => void;
  onToggleGroup: (group: TaskAssigneeGroup) => void;
  onGroupLayout: (groupKey: string, y: number) => void;
  onGroupBodyLayout: (groupKey: string, y: number) => void;
  onTaskLayout: (taskId: string, y: number) => void;
  onChangeStatus: (task: Task, status: Task["status"]) => void;
  onEditTask: (task: Task) => void;
  onOpenRelatedTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onTaskTitleChange: (value: string) => void;
  onTaskDescriptionChange: (value: string) => void;
  onTaskStartsAtChange: (value: string) => void;
  onTaskDueAtChange: (value: string) => void;
  onTaskAssigneeChange: (value: string) => void;
  onTaskDependenciesChange: (value: TaskDependencyDraft[]) => void;
  onCloseEditor: () => void;
  onDismissSchedulePreview: () => void;
  onSaveTask: (action?: TaskScheduleAction) => void;
};

function ProjectTasksTab({
  project,
  tasks,
  groups,
  members,
  currentUserId,
  expandedGroups,
  focusedTaskId,
  taskView,
  workFilter,
  editor,
  onBeginTask,
  onViewChange,
  onFilterChange,
  onToggleGroup,
  onGroupLayout,
  onGroupBodyLayout,
  onTaskLayout,
  onChangeStatus,
  onEditTask,
  onOpenRelatedTask,
  onDeleteTask,
  onTaskTitleChange,
  onTaskDescriptionChange,
  onTaskStartsAtChange,
  onTaskDueAtChange,
  onTaskAssigneeChange,
  onTaskDependenciesChange,
  onCloseEditor,
  onDismissSchedulePreview,
  onSaveTask,
}: ProjectTasksTabProps) {
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task._id, task])), [tasks]);
  const [showFilters, setShowFilters] = useState(false);
  const shown = filterProjectWork(tasks, tasksById, workFilter, currentUserId, Date.now());
  const visibleIds = new Set(shown.map((task) => task._id));
  const visibleGroups = workFilter === "all" ? groups : groups
    .map((item) => ({ ...item, tasks: item.tasks.filter((task) => visibleIds.has(task._id)) }))
    .filter((item) => item.tasks.length);
  return (
    <>
      <View style={styles.taskListTitleRow}>
        <View style={styles.contactText}>
          <Text style={styles.pageTitle}>Công việc</Text>
          <Text style={styles.muted}>{shown.length} / {tasks.length} công việc</Text>
        </View>
        {canCreateTask(project) && (
          <Pressable
            accessibilityRole="button"
            onPress={() => onBeginTask()}
            style={({ pressed }) => [styles.topCreateButton, pressed && styles.cardPressed]}
          >
            <Text style={styles.topCreateIcon}>＋</Text>
            <Text style={styles.topCreateText}>Tạo việc</Text>
          </Pressable>
        )}
      </View>
      <View style={w.viewChooser}>
        {([["board", "Bảng", "columns"], ["people", "Theo người", "users"], ["dependencies", "Liên kết", "git-merge"]] as const).map(([mode, label, icon]) => (
          <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: taskView === mode }}
            onPress={() => onViewChange(mode)}
            style={[w.viewTab, taskView === mode && w.selectedView]}>
            <Icon name={icon} size={15} />
            <Text style={[w.toolbarTabText, taskView === mode && w.activeToolbarText]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {taskView !== "dependencies" && <View style={w.headingRow}>
        <Text style={styles.muted}>{projectWorkFilters.find(([value]) => value === workFilter)?.[1]}</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showFilters }}
          onPress={() => setShowFilters((open) => !open)} style={styles.scopeChip}>
          <Text style={styles.scopeChipText}>{showFilters ? "Ẩn bộ lọc" : "Lọc công việc"}</Text>
        </Pressable>
      </View>}
      {taskView === "dependencies" && <ProjectDependencyPanel key={project._id} projectId={project._id} tasks={tasksById} onOpenTask={onOpenRelatedTask} />}
      {showFilters && taskView !== "dependencies" && (
        <View style={styles.wrap}>
          {projectWorkFilters.map(([filter, label]) => (
            <Pressable key={filter} accessibilityRole="radio" accessibilityState={{ checked: filter === workFilter }}
              onPress={() => onFilterChange(filter)} style={[styles.scopeChip, filter === workFilter && styles.activeScopeChip]}>
              <Text style={[styles.scopeChipText, filter === workFilter && styles.activeScopeChipText]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {taskView === "board" && (
        <ProjectTaskBoard tasks={shown} tasksById={tasksById} project={project} members={members}
          currentUserId={currentUserId} onChangeStatus={onChangeStatus} onEditTask={onEditTask} onDeleteTask={onDeleteTask} />
      )}
      {taskView === "people" && !visibleGroups.length && (
        <View style={styles.emptyCard}>
          <Text style={styles.strong}>{tasks.length ? "Không có công việc phù hợp" : "Chưa có công việc"}</Text>
        </View>
      )}
      {taskView === "people" && visibleGroups.map((group) => (
        <TaskGroup
          key={group.key}
          group={group}
          tasksById={tasksById}
          project={project}
          currentUserId={currentUserId}
          expanded={expandedGroups[group.key] ?? group.isCurrentUser}
          focusedTaskId={focusedTaskId}
          onToggle={() => onToggleGroup(group)}
          onGroupLayout={onGroupLayout}
          onBodyLayout={onGroupBodyLayout}
          onTaskLayout={onTaskLayout}
          onChangeStatus={onChangeStatus}
          onEditTask={onEditTask}
          onDeleteTask={onDeleteTask}
        />
      ))}
      <TaskEditor
        project={project}
        visible={editor.visible}
        saving={editor.saving}
        error={editor.error}
        scheduleChanged={editor.scheduleChanged}
        schedulePreview={editor.schedulePreview}
        editTask={editor.editTask}
        title={editor.title}
        description={editor.description}
        startsAt={editor.startsAt}
        dueAt={editor.dueAt}
        assigneeId={editor.assigneeId}
        tasks={tasksById}
        dependencies={editor.dependencies}
        members={members}
        currentUserId={currentUserId}
        onTitleChange={onTaskTitleChange}
        onDescriptionChange={onTaskDescriptionChange}
        onStartsAtChange={onTaskStartsAtChange}
        onDueAtChange={onTaskDueAtChange}
        onAssigneeChange={onTaskAssigneeChange}
        onDependenciesChange={onTaskDependenciesChange}
        onClose={onCloseEditor}
        onDismissPreview={onDismissSchedulePreview}
        onSave={onSaveTask}
      />
    </>
  );
}

export default memo(ProjectTasksTab);
