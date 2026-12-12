import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { isProjectGroup } from "../../../shared/projectHierarchy.ts";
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
import ProjectWorkloadPanel from "./ProjectWorkloadPanel.tsx";
import EmptyState from "../ui/EmptyState.tsx";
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
    estimate: string;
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
  onChangeStatus: (task: Task, status: Task["status"], note?: string) => void;
  onEditTask: (task: Task) => void;
  onOpenRelatedTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onTaskTitleChange: (value: string) => void;
  onTaskDescriptionChange: (value: string) => void;
  onTaskEstimateChange: (value: string) => void;
  onSaveWorkloadCapacity: (memberId: string, minutes: number | null) => Promise<void>;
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
  onTaskEstimateChange,
  onSaveWorkloadCapacity,
  onTaskStartsAtChange,
  onTaskDueAtChange,
  onTaskAssigneeChange,
  onTaskDependenciesChange,
  onCloseEditor,
  onDismissSchedulePreview,
  onSaveTask,
}: ProjectTasksTabProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task._id, task])), [tasks]);
  const { width } = useWindowDimensions();
  const projectGroup = isProjectGroup(project);
  const view = projectGroup ? "people" : taskView;
  const showTaskList = view === "board" || view === "people";
  const [showFilters, setShowFilters] = useState(false);
  const shown = filterProjectWork(tasks, tasksById, workFilter, currentUserId, Date.now());
  const filtered = workFilter !== "all";
  const filterLabel = uiCopy(projectWorkFilters.find(([value]) => value === workFilter)?.[1] ?? "");
  const matchCount = t(`${shown.length} việc`, `${shown.length} ${shown.length === 1 ? "task" : "tasks"}`);
  const clearFilter = () => onFilterChange("all");
  const visibleIds = new Set(shown.map((task) => task._id));
  const visibleGroups = workFilter === "all" ? groups : groups
    .map((item) => ({ ...item, tasks: item.tasks.filter((task) => visibleIds.has(task._id)) }))
    .filter((item) => item.tasks.length);
  return (
    <>
      <View style={styles.taskListTitleRow}>
        <View style={styles.contactText}>
          <Text style={styles.pageTitle}>{uiCopy("Công việc")}</Text>
          {(!showTaskList || !filtered) && <Text style={styles.muted}>{shown.length} / {tasks.length} {uiCopy("công việc")}</Text>}
        </View>
        {canCreateTask(project) && (
          <Pressable
            accessibilityRole="button"
            onPress={() => onBeginTask()}
            style={({ pressed }) => [styles.topCreateButton, pressed && styles.cardPressed]}
          >
            <Text style={styles.topCreateIcon}>＋</Text>
            <Text style={styles.topCreateText}>{uiCopy("Tạo việc")}</Text>
          </Pressable>
        )}
      </View>
      {!projectGroup && <View style={w.viewChooser}>
        {([["board", uiCopy("Bảng"), "columns"], ["people", uiCopy("Theo người"), "users"], ["dependencies", uiCopy("Liên kết"), "git-merge"], ["workload", uiCopy("Tải việc"), "clock"]] as const).map(([mode, label, icon]) => (
          <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: taskView === mode }}
            onPress={() => onViewChange(mode)}
            style={[w.viewTab, width < 550 && { flexDirection: "column", minHeight: 48 }, taskView === mode && w.selectedView]}>
            <Icon name={icon} size={15} />
            <Text style={[w.toolbarTabText, taskView === mode && w.activeToolbarText]}>{label}</Text>
          </Pressable>
        ))}
      </View>}
      {!projectGroup && showTaskList && <View style={styles.row}>
        <Text accessibilityLiveRegion="polite" style={[styles.strong, w.filterSummary]}>
          {filtered ? `${filterLabel} · ${matchCount}` : filterLabel}
        </Text>
        <View style={w.actionRow}>
          {filtered && <Pressable accessibilityRole="button" onPress={clearFilter} style={styles.scopeChip}>
            <Text style={styles.scopeChipText}>{uiCopy("Xóa bộ lọc")}</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showFilters }}
            onPress={() => setShowFilters((open) => !open)} style={styles.scopeChip}>
            <Text style={styles.scopeChipText}>{showFilters ? uiCopy("Ẩn bộ lọc") : uiCopy("Lọc công việc")}</Text>
          </Pressable>
        </View>
      </View>}
      {view === "dependencies" && <ProjectDependencyPanel key={project._id} projectId={project._id} canCaptureBaseline={canCreateTask(project)} tasks={tasksById} onOpenTask={onOpenRelatedTask} />}
      {view === "workload" && <ProjectWorkloadPanel key={project._id} project={project} tasks={tasks} members={members} onSaveCapacity={onSaveWorkloadCapacity} />}
      {!projectGroup && showFilters && showTaskList && (
        <View style={styles.wrap}>
          {projectWorkFilters.map(([filter, label]) => (
            <Pressable key={filter} accessibilityRole="radio" accessibilityState={{ checked: filter === workFilter }}
              onPress={() => onFilterChange(filter)} style={[styles.scopeChip, filter === workFilter && styles.activeScopeChip]}>
              <Text style={[styles.scopeChipText, filter === workFilter && styles.activeScopeChipText]}>{uiCopy(label)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {showTaskList && !shown.length && (
        <EmptyState icon={filtered ? "search" : "check-square"}
          title={uiCopy(filtered ? "Không có công việc phù hợp" : "Chưa có công việc")} />
      )}
      {view === "board" && !!shown.length && (
        <ProjectTaskBoard key={workFilter} tasks={shown} tasksById={tasksById} project={project} members={members} filtered={filtered}
          currentUserId={currentUserId} onChangeStatus={onChangeStatus} onEditTask={onEditTask} onOpenRelatedTask={onOpenRelatedTask} onDeleteTask={onDeleteTask} />
      )}
      {view === "people" && visibleGroups.map((group) => (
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
          onOpenRelatedTask={onOpenRelatedTask}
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
        estimate={editor.estimate}
        startsAt={editor.startsAt}
        dueAt={editor.dueAt}
        assigneeId={editor.assigneeId}
        tasks={tasksById}
        dependencies={editor.dependencies}
        members={members}
        currentUserId={currentUserId}
        onTitleChange={onTaskTitleChange}
        onDescriptionChange={onTaskDescriptionChange}
        onEstimateChange={onTaskEstimateChange}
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
