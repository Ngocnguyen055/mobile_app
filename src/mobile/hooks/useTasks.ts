import { uiCopy } from "../services/language.ts";
import {
  useRef, useState,
  type MutableRefObject
} from "react";
import type { ScrollView } from "react-native";
import { taskDependencyBlockedCode } from "../../shared/taskDependencyProgress.ts";
import { defaultTaskPriority, type TaskChecklistItem, type TaskPriority } from "../../shared/taskDetails.ts";
import type { ScheduleOverride, SchedulePreview } from "../../shared/taskSchedule.ts";
import { maxTaskEstimateMinutes } from "../../shared/projectWorkload.ts";
import { ApiError, patchTask, postTask, previewTaskSchedule, removeTask } from "../services/api.ts";
import { putWorkloadCapacity } from "../services/api/tasks.ts";
import { useTaskFocus } from "./useTaskFocus.ts";

import { calendarProjectId } from "../domain/calendarPolicy.ts";
import { canChangeTaskStatus, canCreateTask, canManageTask } from "../domain/projectPolicy.ts";
import { parseTaskDependencies, type TaskDependencyDraft } from "../domain/taskDependencies.ts";
import type { TaskScheduleAction } from "../domain/taskSchedule.ts";
import { hoursInput, parseHours } from "../domain/workload.ts";
import {
  cancelReminder,
  syncReminder,
  type ReminderOffset,
} from "../services/local.ts";
import type { Project, Task, User } from "../types/api.ts";
import type { ProjectTab } from "../types/index.ts";
import { isPlanTaskView, type ProjectTaskView, type ProjectWorkFilter } from "../utils/projectWork.ts";
import {
  formatViDate,
  parseViDateTime,
  toViDateTimeInput,
} from "../utils/calendar.ts";
import { useDialog } from "../components/ui/DialogProvider.tsx";

type UseTasksOptions = {
  project: Project | null;
  projectRef: MutableRefObject<Project | null>;
  currentUserId?: string;
  reminderOffsets: ReminderOffset[];
  contentScroll: MutableRefObject<ScrollView | null>;
  onError: (message: string) => void;
  onTabChange: (tab: ProjectTab) => void;
  onReloadProject: (projectId: string, open?: boolean) => Promise<unknown>;
  onOpenTaskWorkspace: (projectId: string, taskId: string) => Promise<{ tasks: Task[] }>;
  onReloadCalendar: () => Promise<unknown>;
};

const defaultTaskRange = (selectedDay?: Date) => {
  if (selectedDay) {
    const day = formatViDate(selectedDay);
    return { startsAt: `${day} 09:00`, dueAt: `${day} 17:00` };
  }
  const start = new Date();
  start.setSeconds(0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return { startsAt: toViDateTimeInput(start), dueAt: toViDateTimeInput(end) };
};

const userIdOf = (person?: User | string) =>
  typeof person === "string" ? person : person?._id || person?.id || "";

export function useTasks({
  project,
  projectRef,
  currentUserId,
  reminderOffsets,
  contentScroll,
  onError,
  onTabChange,
  onReloadProject,
  onOpenTaskWorkspace,
  onReloadCalendar,
}: UseTasksOptions) {
  const { show: showDialog } = useDialog();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskEstimate, setTaskEstimate] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>(defaultTaskPriority);
  const [taskChecklist, setTaskChecklist] = useState<TaskChecklistItem[]>([]);
  const [taskStartsAt, setTaskStartsAt] = useState(
    () => defaultTaskRange().startsAt,
  );
  const [taskDue, setTaskDue] = useState(() => defaultTaskRange().dueAt);
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDependencies, setTaskDependencies] = useState<TaskDependencyDraft[]>([]);
  const [taskEditorVisible, setTaskEditorVisible] = useState(false);
  const [taskSaving, setTaskSaving] = useState(false);
  const taskRequest = useRef(false);
  const [schedulePreview, setSchedulePreview] = useState<SchedulePreview | null>(null);
  const [scheduleOverrides, setScheduleOverrides] = useState<ScheduleOverride[]>([]);
  const [taskView, setActiveTaskView] = useState<ProjectTaskView>("list");
  const lastTaskView = useRef<ProjectTaskView>("list");
  const lastPlanView = useRef<ProjectTaskView>("timeline");
  const setTaskView = (view: ProjectTaskView) => {
    if (isPlanTaskView(view)) lastPlanView.current = view;
    else lastTaskView.current = view;
    setActiveTaskView(view);
  };
  const selectTaskArea = (plan: boolean) => {
    setActiveTaskView(plan ? lastPlanView.current : lastTaskView.current);
    onTabChange("tasks");
  };
  const [workFilter, setWorkFilter] = useState<ProjectWorkFilter>("all");
  const [expandedTaskGroups, setExpandedTaskGroups] = useState<
    Record<string, boolean>
  >({});
  const {
    focusedTaskId,
    clearFocus,
    focusTask,
    resetFocusLayout,
    onGroupLayout,
    onGroupBodyLayout,
    onTaskLayout,
  } = useTaskFocus(contentScroll);

  const originalStart = editTask?.startsAt ? toViDateTimeInput(editTask.startsAt) : "";
  const originalDue = editTask?.dueAt ? toViDateTimeInput(editTask.dueAt) : "";
  const previousDependencies = editTask?.dependencies ?? [];
  const dependenciesChanged = taskDependencies.length !== previousDependencies.length ||
    taskDependencies.some((link, index) => {
      const previous = previousDependencies[index];
      return !previous || link.predecessorId !== previous.predecessorId || link.type !== previous.type ||
        Number(link.lagMinutes.trim().replace(/^−/, "-")) !== (previous.lagMinutes ?? 0);
    });
  const taskScheduleChanged = !!editTask && (dependenciesChanged || taskStartsAt !== originalStart || taskDue !== originalDue ||
    taskAssignee !== userIdOf(editTask.assignee) || scheduleOverrides.length > 0);

  const resetTaskForm = (selectedDay?: Date) => {
    const range = defaultTaskRange(selectedDay);
    setEditTask(null);
    setTaskTitle("");
    setTaskDescription("");
    setTaskEstimate("");
    setTaskPriority(defaultTaskPriority);
    setTaskChecklist([]);
    setTaskStartsAt(range.startsAt);
    setTaskDue(range.dueAt);
    setTaskAssignee("");
    setTaskDependencies([]);
    setSchedulePreview(null);
    setScheduleOverrides([]);
  };

  const resetTaskWorkspace = () => {
    resetTaskForm();
    setTaskEditorVisible(false);
    setTaskSaving(false);
    setTaskView("list");
    lastPlanView.current = "timeline";
    setWorkFilter("all");
    setExpandedTaskGroups({});
    clearFocus();
    resetFocusLayout();
  };

  const beginNewTask = (prefill?: Pick<Task, "title" | "description">, selectedDay?: Date) => {
    const activeProject = projectRef.current;
    if (!activeProject || !canCreateTask(activeProject)) return;
    resetTaskForm(selectedDay);
    if (prefill) {
      setTaskTitle(prefill.title);
      setTaskDescription(prefill.description);
    }
    onError("");
    clearFocus();
    onTabChange("tasks");
    setTaskEditorVisible(true);
  };

  const openTaskBoard = (filter: ProjectWorkFilter = "all") => {
    clearFocus();
    resetFocusLayout();
    setTaskView("list");
    setWorkFilter(filter);
    onTabChange("tasks");
  };

  const closeTaskEditor = () => {
    if (taskSaving) return;
    setTaskEditorVisible(false);
    resetTaskForm();
    onError("");
  };

  const saveTask = async (action?: TaskScheduleAction) => {
    if (!project || taskRequest.current) return;
    const canSave = editTask
      ? canManageTask(project, editTask)
      : canCreateTask(project);
    if (!canSave) throw new Error(uiCopy("Bạn không có quyền lưu công việc này."));
    if (!taskTitle.trim())
      throw new Error(uiCopy("Tên công việc không được để trống."));
    const startsAt = editTask && taskStartsAt === originalStart ? editTask.startsAt : parseViDateTime(taskStartsAt).toISOString();
    const dueAt = editTask && taskDue === originalDue ? editTask.dueAt : parseViDateTime(taskDue).toISOString();
    if (startsAt && dueAt && Date.parse(dueAt) <= Date.parse(startsAt))
      throw new Error(uiCopy("Thời gian kết thúc phải sau thời gian bắt đầu."));
    const dependencies = parseTaskDependencies(taskDependencies);
    const estimatedMinutes = parseHours(taskEstimate, maxTaskEstimateMinutes, uiCopy("Thời lượng ước tính"));
    const checklist = taskChecklist.map(({ title, done }) => ({ title: title.trim(), done })).filter(({ title }) => title);
    const data = {
      title: taskTitle.trim(),
      description: taskDescription.trim(),
      assignee: taskAssignee || null,
      ...(estimatedMinutes !== (editTask?.estimatedMinutes ?? null) && { estimatedMinutes }),
      ...(taskPriority !== (editTask?.priority ?? defaultTaskPriority) && { priority: taskPriority }),
      ...(checklist.length !== (editTask?.checklist?.length ?? 0) || checklist.some((item, index) =>
        item.title !== editTask?.checklist?.[index]?.title || item.done !== editTask?.checklist?.[index]?.done) ? { checklist } : {}),
      ...(dependenciesChanged ? { dependencies } : {}),
    };
    const patch = {
      ...data,
      ...(taskStartsAt !== originalStart && { startsAt: startsAt ?? undefined }),
      ...(taskDue !== originalDue && { dueAt: dueAt ?? undefined }),
    };
    taskRequest.current = true;
    setTaskSaving(true);
    try {
      if (editTask && (action?.overrides || (taskScheduleChanged && !schedulePreview))) {
        const result = await previewTaskSchedule(project._id, editTask._id, {
          ...patch, version: editTask.version, overrides: action?.overrides ?? scheduleOverrides,
        });
        setScheduleOverrides(result.overrides);
        setSchedulePreview(result);
        onError("");
        return;
      }
      if (schedulePreview && !schedulePreview.token) return;
      const saved = editTask
        ? await patchTask(project._id, editTask._id, { ...patch, version: editTask.version, scheduleToken: schedulePreview?.token ?? undefined,
          overrides: schedulePreview?.overrides, acceptScheduleConflicts: action?.acceptConflicts })
        : await postTask(project._id, { ...data, startsAt: startsAt!, dueAt: dueAt! });
      resetTaskForm();
      setTaskEditorVisible(false);
      let reminderWarning = "";
      try {
        if (userIdOf(saved.assignee) === currentUserId)
          await syncReminder(saved, reminderOffsets);
        else await cancelReminder(saved._id);
        for (const move of schedulePreview?.moves ?? []) {
          if (move.assigneeId === currentUserId) await syncReminder({ _id: move.taskId, title: move.title, status: "todo", project: project._id, dueAt: move.after.dueAt }, reminderOffsets);
        }
      } catch (caught) {
        reminderWarning = uiCopy("Công việc đã lưu nhưng chưa cập nhật được nhắc hẹn: {0}", String(caught));
      }
      await Promise.all([
        onReloadProject(project._id, false),
        onReloadCalendar(),
      ]);
      if (reminderWarning) onError(reminderWarning);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setSchedulePreview(null);
      throw error;
    } finally {
      taskRequest.current = false;
      setTaskSaving(false);
    }
  };

  const selectTask = (task: Task) => {
    const taskProject = projectRef.current;
    if (!taskProject || !canManageTask(taskProject, task)) {
      void openTaskInList(task).catch((error) => onError(String(error)));
      return;
    }
    setEditTask(task);
    setTaskTitle(task.title);
    setTaskDescription(task.description);
    setTaskEstimate(hoursInput(task.estimatedMinutes));
    setTaskPriority(task.priority ?? defaultTaskPriority);
    setTaskChecklist(task.checklist ?? []);
    setTaskStartsAt(task.startsAt ? toViDateTimeInput(task.startsAt) : "");
    setTaskDue(task.dueAt ? toViDateTimeInput(task.dueAt) : "");
    setSchedulePreview(null);
    setScheduleOverrides([]);
    setTaskAssignee(userIdOf(task.assignee));
    setTaskDependencies((task.dependencies ?? []).map((dependency) => ({
      ...dependency,
      lagMinutes: dependency.lagMinutes ? String(dependency.lagMinutes) : "",
    })));
    onTabChange("tasks");
    onError("");
    clearFocus();
    setTaskEditorVisible(true);
  };

  const openTaskInList = async (task: Task, workspaceReset = false) => {
    const projectId = calendarProjectId(task.project);
    if (!projectId) throw new Error(uiCopy("Công việc không còn thuộc dự án hợp lệ."));
    if (projectRef.current?._id !== projectId) await onReloadProject(projectId);
    const groupKey = userIdOf(task.assignee) || "unassigned";
    resetTaskForm();
    setTaskEditorVisible(false);
    clearFocus();
    if (workspaceReset || taskView !== "people" || workFilter !== "all") resetFocusLayout();
    setTaskView("people");
    setWorkFilter("all");
    focusTask(task._id, groupKey);
    setExpandedTaskGroups((current) => ({ ...current, [groupKey]: true }));
    onError("");
    onTabChange("tasks");
  };

  const openTaskFromCalendar = async (task: Pick<Task, "_id" | "project">) => {
    const id = calendarProjectId(task.project);
    if (!id) throw new Error(uiCopy("Công việc không còn thuộc dự án hợp lệ."));
    const { tasks: currentTasks } = await onOpenTaskWorkspace(id, task._id);
    const current = currentTasks.find((row) => row._id === task._id);
    if (current) await openTaskInList(current, true);
  };

  const changeStatus = async (task: Task, status: Task["status"], workflowNote?: string) => {
    if (!project) return;
    if (!currentUserId || !canChangeTaskStatus(project, task, currentUserId))
      throw new Error(uiCopy("Bạn không có quyền cập nhật trạng thái công việc này."));
    const saved = await patchTask(project._id, task._id, { status, version: task.version, workflowNote }).catch((error: unknown) => {
      if (!(error instanceof ApiError) || error.code !== taskDependencyBlockedCode) throw error;
      showDialog(status === "done" ? uiCopy("Chưa thể hoàn thành") : uiCopy("Chưa thể bắt đầu"),
        error.message, undefined, { tone: "warning", icon: "link" });
      return null;
    });
    if (!saved) {
      await onReloadProject(project._id, false);
      return;
    }
    try {
      if (userIdOf(saved.assignee) === currentUserId)
        await syncReminder(saved, reminderOffsets);
      else await cancelReminder(saved._id);
    } catch (caught) {
      onError(
        uiCopy("Trạng thái đã lưu nhưng chưa cập nhật được nhắc hẹn: {0}", String(caught)),
      );
    }
    await Promise.all([
      onReloadProject(project._id, false),
      onReloadCalendar(),
    ]);
  };

  const deleteTask = async (task: Task) => {
    const id = calendarProjectId(task.project) || project?._id;
    if (!id) throw new Error(uiCopy("Không xác định được dự án của công việc."));
    const taskProject = projectRef.current;
    if (!taskProject || taskProject._id !== id || !canManageTask(taskProject, task))
      throw new Error(uiCopy("Bạn không có quyền xóa công việc này."));
    await removeTask(id, task._id);
    try {
      await cancelReminder(task._id);
    } catch (caught) {
      onError(uiCopy("Công việc đã xóa nhưng chưa hủy được nhắc hẹn: {0}", String(caught)));
    }
    await onReloadCalendar();
    if (project?._id === id) await onReloadProject(id, false);
  };

  const updateChecklist = async (task: Task, checklist: TaskChecklistItem[]) => {
    const id = calendarProjectId(task.project);
    if (!id) return;
    try {
      const saved = await patchTask(id, task._id, { version: task.version, checklist });
      setTasks((current) => current.map((row) => row._id === saved._id && row.version <= saved.version
        ? { ...row, checklist: saved.checklist, version: saved.version } : row));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) await onReloadProject(id, false);
      throw error;
    }
  };

  return {
    tasks,
    setTasks,
    editTask,
    taskTitle,
    setTaskTitle,
    taskDescription,
    setTaskDescription,
    taskEstimate,
    setTaskEstimate,
    taskPriority,
    setTaskPriority,
    taskChecklist,
    setTaskChecklist,
    updateChecklist,
    saveWorkloadCapacity: async (memberId: string, minutes: number | null) => {
      if (!project) return;
      await putWorkloadCapacity(project._id, memberId, minutes);
      if (projectRef.current?._id === project._id) await onReloadProject(project._id, false);
    },
    taskStartsAt,
    setTaskStartsAt,
    taskDue,
    setTaskDue,
    taskAssignee,
    setTaskAssignee,
    taskDependencies,
    setTaskDependencies,
    taskEditorVisible,
    taskSaving,
    taskScheduleChanged,
    schedulePreview,
    dismissSchedulePreview: () => { setSchedulePreview(null); onError(""); },
    taskView,
    setTaskView,
    selectTaskArea,
    workFilter,
    setWorkFilter,
    openTaskBoard,
    expandedTaskGroups,
    setExpandedTaskGroups,
    focusedTaskId,
    resetTaskForm,
    resetTaskWorkspace,
    beginNewTask,
    closeTaskEditor,
    saveTask,
    selectTask,
    openTaskInList,
    openTaskFromCalendar,
    changeStatus,
    deleteTask,
    onGroupLayout,
    onGroupBodyLayout,
    onTaskLayout,
  };
}
