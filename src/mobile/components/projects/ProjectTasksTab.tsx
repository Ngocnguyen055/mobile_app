import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isProjectGroup } from "../../../shared/projectHierarchy.ts";
import type { SchedulePreview } from "../../../shared/taskSchedule.ts";

import type { Project, Task, User } from "../../services/api.ts";
import { canCreateTask } from "../../domain/projectPolicy.ts";
import type { TaskDependencyDraft } from "../../domain/taskDependencies.ts";
import type { TaskScheduleAction } from "../../domain/taskSchedule.ts";
import { filterProjectWork, isPlanTaskView, projectWorkFilters, type ProjectTaskView, type ProjectWorkFilter } from "../../utils/projectWork.ts";
import type { TaskAssigneeGroup } from "../../utils/taskGroups.ts";
import TaskEditor from "../tasks/TaskEditor.tsx";
import TaskGroup from "../tasks/TaskGroup.tsx";
import ProjectTaskBoard from "./ProjectTaskBoard.tsx";
import ProjectTaskList from "./ProjectTaskList.tsx";
import ProjectDependencyPanel from "./ProjectDependencyPanel.tsx";
import ProjectWorkloadPanel from "./ProjectWorkloadPanel.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";
import { colors, radius } from "../../styles/theme.ts";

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
  onSaveChecklist: React.ComponentProps<typeof ProjectTaskList>["onSaveChecklist"];
  details: React.ComponentProps<typeof TaskEditor>["details"];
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
  onSaveChecklist,
  details,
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
  const projectGroup = isProjectGroup(project);
  const view = projectGroup ? "people" : taskView;
  const showTaskList = !isPlanTaskView(view);
  const { show: showDialog } = useDialog();
  const shown = filterProjectWork(tasks, tasksById, workFilter, currentUserId, Date.now());
  const filtered = workFilter !== "all";
  const filterLabel = uiCopy(projectWorkFilters.find(([value]) => value === workFilter)?.[1] ?? "");
  const matchCount = t(`${shown.length} việc`, `${shown.length} ${shown.length === 1 ? "task" : "tasks"}`);
  const clearFilter = () => onFilterChange("all");
  const visibleIds = new Set(shown.map((task) => task._id));
  // "Công việc" shows the task lists; "Kế hoạch" switches between the planning views.
  const planning = isPlanTaskView(view);
  const views: (readonly [ProjectTaskView, string])[] = planning
    ? [["timeline", uiCopy("Dòng thời gian")], ["dependencies", uiCopy("Phụ thuộc")], ["history", uiCopy("Lịch sử")], ["workload", uiCopy("Tải việc")]]
    : [["list", uiCopy("Danh sách")], ["board", uiCopy("Bảng Kanban")], ["people", uiCopy("Theo người")]];
  const currentViewLabel = views.find(([mode]) => mode === view)?.[1] ?? views[0][1];
  const openViewMenu = () => showDialog(uiCopy(planning ? "Chế độ kế hoạch" : "Cách xem công việc"), undefined, [
    ...views.map(([mode, label]) => ({ text: label, selected: mode === taskView, onPress: () => onViewChange(mode) })),
    { text: uiCopy("Đóng"), style: "cancel" as const },
  ], { presentation: "sheet" });
  const openFilterMenu = () => showDialog(uiCopy("Lọc công việc"), undefined, [
    ...projectWorkFilters.map(([filter, label]) => ({ text: uiCopy(label), selected: filter === workFilter, onPress: () => onFilterChange(filter) })),
    { text: uiCopy("Đóng"), style: "cancel" as const },
  ], { presentation: "sheet" });
  const visibleGroups = workFilter === "all" ? groups : groups
    .map((item) => ({ ...item, tasks: item.tasks.filter((task) => visibleIds.has(task._id)) }))
    .filter((item) => item.tasks.length);
  return (
    <>
      <View style={local.bar}>
        {projectGroup ? <Text accessibilityRole="header" style={local.viewLabel}>{uiCopy("Theo người")}</Text> : (
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Cách xem: {0}", currentViewLabel)} onPress={openViewMenu}
            style={({ pressed }) => [local.viewButton, pressed && local.pressed]}>
            <Text style={local.viewLabel}>{currentViewLabel}</Text>
            <Icon name="chevron-down" size={18} color={colors.text} />
          </Pressable>
        )}
        <View style={local.spacer} />
        {!projectGroup && showTaskList && <View>
          <IconButton icon="filter" label={`${uiCopy("Lọc công việc")}: ${filterLabel}`} onPress={openFilterMenu} />
          {filtered && <View pointerEvents="none" style={local.filterDot} />}
        </View>}
        {canCreateTask(project) && !planning && (
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Tạo việc")} onPress={() => onBeginTask()}
            style={({ pressed }) => [local.create, pressed && local.pressed]}>
            <Icon name="plus" size={24} color={colors.primary} />
          </Pressable>
        )}
      </View>
      {!projectGroup && showTaskList && filtered && (
        <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Xóa bộ lọc")} onPress={clearFilter} style={local.chip}>
          <Text accessibilityLiveRegion="polite" style={local.chipText}>{`${filterLabel} · ${matchCount}`}</Text>
          <Icon name="x" size={14} color={colors.primaryDark} />
        </Pressable>
      )}
      {(view === "dependencies" || view === "timeline" || view === "history") && <ProjectDependencyPanel key={project._id}
        view={view === "dependencies" ? "links" : view} projectId={project._id} canCaptureBaseline={!project.archived && !!project.permissions.manageProject} tasks={tasksById} onOpenTask={onOpenRelatedTask} />}
      {view === "workload" && <ProjectWorkloadPanel key={project._id} project={project} tasks={tasks} members={members} onSaveCapacity={onSaveWorkloadCapacity} />}
      {showTaskList && !shown.length && (
        <EmptyState icon={filtered ? "search" : "check-square"}
          title={uiCopy(filtered ? "Không có công việc phù hợp" : "Chưa có công việc")} />
      )}
      {view === "list" && !!shown.length && (
        <ProjectTaskList tasks={shown} tasksById={tasksById} project={project} members={members} currentUserId={currentUserId}
          onChangeStatus={onChangeStatus} onSaveChecklist={onSaveChecklist} onEdit={onEditTask} onOpenRelatedTask={onOpenRelatedTask} onDelete={onDeleteTask} />
      )}
      {view === "board" && !!shown.length && (
        <ProjectTaskBoard key={workFilter} tasks={shown} tasksById={tasksById} project={project} members={members} filtered={filtered}
          currentUserId={currentUserId} onChangeStatus={onChangeStatus} onSaveChecklist={onSaveChecklist} onEditTask={onEditTask} onOpenRelatedTask={onOpenRelatedTask} onDeleteTask={onDeleteTask} />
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
          onSaveChecklist={onSaveChecklist}
          onEditTask={onEditTask}
          onOpenRelatedTask={onOpenRelatedTask}
          onDeleteTask={onDeleteTask}
        />
      ))}
      <TaskEditor
        details={details}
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

const local = StyleSheet.create({
  bar: { minHeight: 52, flexDirection: "row", alignItems: "center", marginTop: -4, marginRight: -8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  viewButton: { minHeight: 48, flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 6, paddingRight: 8 },
  viewLabel: { color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: "600", flexShrink: 1 },
  spacer: { flex: 1 },
  pressed: { opacity: 0.6 },
  create: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  filterDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  chip: { alignSelf: "flex-start", minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12,
    borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  chipText: { color: colors.primaryDark, fontSize: 13, fontWeight: "600" },
});

export default memo(ProjectTasksTab);
