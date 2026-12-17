import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo, useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { SchedulePreview } from "../../../shared/taskSchedule.ts";

import type { Project, Task, User } from "../../services/api.ts";
import { canManageTask, roleLabels } from "../../domain/projectPolicy.ts";
import type { TaskDependencyDraft } from "../../domain/taskDependencies.ts";
import type { TaskScheduleAction } from "../../domain/taskSchedule.ts";
import { formatViDateTime, parsedDateOrUndefined } from "../../utils/calendar.ts";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import { styles } from "../../styles/app.ts";
import { filterTaskMembers, orderTaskAssignees, taskAssigneeRole } from "../../utils/taskGroups.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import TextField from "../ui/TextField.tsx";
import TaskDependenciesEditor from "./TaskDependenciesEditor.tsx";
import TaskEditorScroll from "./TaskEditorScroll.tsx";
import TaskDetailsFields from "./TaskDetailsFields.tsx";
import TaskScheduleReview, { type ScheduleOverviewView } from "./TaskScheduleReview.tsx";
import TaskWorkloadHint from "./TaskWorkloadHint.tsx";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";

type TaskEditorProps = {
  details: Omit<React.ComponentProps<typeof TaskDetailsFields>, "disabled">;
  project: Project;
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
  tasks: ReadonlyMap<string, Task>;
  dependencies: TaskDependencyDraft[];
  members: User[];
  currentUserId: string;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onEstimateChange: (value: string) => void;
  onStartsAtChange: (value: string) => void;
  onDueAtChange: (value: string) => void;
  onAssigneeChange: (value: string) => void;
  onDependenciesChange: (value: TaskDependencyDraft[]) => void;
  onClose: () => void;
  onDismissPreview: () => void;
  onSave: (action?: TaskScheduleAction) => void;
};

function TaskEditor({
  details,
  project,
  visible,
  saving,
  error,
  scheduleChanged,
  schedulePreview,
  editTask,
  title,
  description,
  estimate,
  startsAt,
  dueAt,
  assigneeId,
  tasks,
  dependencies,
  members,
  currentUserId,
  onTitleChange,
  onDescriptionChange,
  onEstimateChange,
  onStartsAtChange,
  onDueAtChange,
  onAssigneeChange,
  onDependenciesChange,
  onClose,
  onDismissPreview,
  onSave,
}: TaskEditorProps) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const fullScreen = !isLargeScreen;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [editingDependency, setEditingDependency] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean | null>(null);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [scheduleFocus, setScheduleFocus] = useState<string | null>(null);
  const [overviewView, setOverviewView] = useState<ScheduleOverviewView>("timeline");
  const canAddDependencies = canManageTask(project, editTask ?? { assignee: assigneeId });
  const needsDependencyChange = !canAddDependencies && dependencies.length > 0;
  const advancedExpanded = needsDependencyChange ||
    (advancedOpen ?? (isLargeScreen || !!estimate.trim() || dependencies.length > 0));
  const advancedLocked = saving || editingDependency || needsDependencyChange;
  const saveDisabled =
    saving || editingSchedule || !title.trim() ||
    (schedulePreview ? !schedulePreview.token || !!schedulePreview.issues.length : editingDependency || needsDependencyChange);
  const focusSchedule = (focus: string | null) => { setEditingSchedule(false); setScheduleFocus(focus); };
  const close = schedulePreview ? (scheduleFocus ? () => focusSchedule(null) : onDismissPreview) : onClose;
  const action = schedulePreview ? t("Tiếp tục", "Continue")
    : editTask ? (scheduleChanged ? uiCopy("Xem tác động") : uiCopy("Lưu thay đổi")) : uiCopy("Xác nhận tạo công việc");
  const selectedAssignee = members.find((member) => member._id === assigneeId);
  const assigneeName = (selectedAssignee?.name || uiCopy("Chưa phân công")) +
    (selectedAssignee?._id === currentUserId ? uiCopy(" (Bạn)") : "");
  const orderedMembers = orderTaskAssignees(
    project,
    members,
    currentUserId,
  );
  const filteredMembers = filterTaskMembers(orderedMembers, search);

  useEffect(() => {
    if (!visible) return;
    setPickerOpen(false);
    setSearch("");
    setAdvancedOpen(null);
  }, [visible, editTask?._id]);
  useEffect(() => {
    setEditingSchedule(false);
    if (!schedulePreview) { setScheduleFocus(null); setOverviewView("timeline"); }
  }, [schedulePreview]);

  const selectAssignee = (id: string) => {
    onAssigneeChange(id);
    setPickerOpen(false);
    setSearch("");
  };

  const save = () => {
    Keyboard.dismiss();
    if (!schedulePreview) { onSave(); return; }
    const count = schedulePreview.conflicts.length;
    const summary = [t(`Cập nhật ${schedulePreview.moves.length + 1} công việc.`, `Update ${schedulePreview.moves.length + 1} tasks.`),
      schedulePreview.finishAfter ? uiCopy("Mốc kết thúc theo lịch ·") + " " + formatViDateTime(schedulePreview.finishAfter) : "",
      count ? uiCopy("Bạn có thể giữ lịch nếu các việc làm xen kẽ được.") : "",
    ].filter(Boolean).join("\n");
    showDialog(count ? uiCopy("{0} khoảng trùng giờ", count) : uiCopy("Áp dụng đổi lịch"), summary, [
      { text: uiCopy("Hủy"), style: "cancel" },
      ...(count ? [{ text: uiCopy("Xem các khoảng trùng"), style: "secondary" as const, onPress: () => focusSchedule("overlaps") }] : []),
      { text: count ? uiCopy("Giữ lịch và áp dụng") : uiCopy("Áp dụng đổi lịch"), onPress: () => onSave({ acceptConflicts: count > 0 }) },
    ], { cancelable: true, tone: count ? "warning" : "info", icon: "clock" });
  };

  const renderReview = (focus: string | null) => schedulePreview && <TaskScheduleReview preview={schedulePreview} members={members} saving={saving || (isLargeScreen && !focus && editingSchedule)}
    focus={focus} selectedTaskId={scheduleFocus} onFocus={(next) => { if (!saving) focusSchedule(next); }} onEditRoot={onDismissPreview}
    overviewView={overviewView} onOverviewViewChange={setOverviewView}
    onEditingChange={setEditingSchedule} onVerify={(overrides) => onSave({ overrides })} />;

  return (
    <DialogModal
      transparent={!fullScreen}
      animationType="slide"
      visible={visible}
      onRequestClose={() => { if (!saving) close(); }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.modalOverlay, isLargeScreen && styles.taskEditorOverlayWide]}
      >
        {!fullScreen && <Pressable
          accessibilityLabel={uiCopy("Đóng")}
          disabled={saving}
          onPress={close}
          style={[styles.modalDismissArea, isLargeScreen && styles.taskEditorBackdropWide]}
        />}
        <SafeAreaView edges={fullScreen ? ["top", "left", "right"] : ["left", "right"]} style={[styles.taskEditorSheet, fullScreen && styles.taskEditorFullScreen, isLargeScreen && styles.taskEditorSheetWide, isLargeScreen && !schedulePreview && styles.taskEditorFormWide]}>
          <View style={[styles.createProjectHeader, fullScreen && styles.taskEditorHeader]}>
            {fullScreen && <IconButton icon="arrow-left" label={uiCopy("Quay lại")} disabled={saving} onPress={close} />}
            <View style={styles.modalTitleCopy}>
              <Text accessibilityRole="header" style={styles.heading}>
                {schedulePreview ? (isLargeScreen || !scheduleFocus ? t("Dời lịch", "Reschedule") : scheduleFocus === "overlaps" ? uiCopy("Khoảng trùng giờ") : uiCopy("Chi tiết đổi lịch")) : editTask ? uiCopy("Sửa công việc") : uiCopy("Tạo công việc mới")}
              </Text>
            </View>
            {!fullScreen && <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiCopy("Đóng")}
              disabled={saving}
              onPress={close}
              style={styles.modalCloseButton}
            >
              <Text style={styles.modalCloseText}>{uiCopy("×")}</Text>
            </Pressable>}
          </View>
          {!!error && <Text style={styles.error}>{error}</Text>}
          {schedulePreview ? <View style={isLargeScreen ? styles.taskScheduleSplit : styles.taskScheduleMaster}>
            <View style={[styles.taskScheduleMaster, !isLargeScreen && !!scheduleFocus && styles.taskScheduleHidden]}>
              <TaskEditorScroll>{renderReview(null)}</TaskEditorScroll>
            </View>
            {(isLargeScreen || !!scheduleFocus) && <View style={isLargeScreen ? styles.taskScheduleDetail : styles.taskScheduleMaster}>
              {isLargeScreen && <Text accessibilityRole="header" style={styles.heading}>{scheduleFocus === "overlaps" ? uiCopy("Khoảng trùng giờ") : uiCopy("Chi tiết công việc")}</Text>}
              {scheduleFocus ? <TaskEditorScroll key={scheduleFocus}>{renderReview(scheduleFocus)}</TaskEditorScroll> :
                <Text style={styles.muted}>{uiCopy("Chọn một việc trên sơ đồ hoặc trong bảng lịch.")}</Text>}
            </View>}
          </View> : <TaskEditorScroll key={editTask?._id ?? "new"}>
            <View style={styles.taskEditorField}>
              <Text style={styles.fieldLabel}>{uiCopy("Tên công việc")}</Text>
              <TextField
                label={uiCopy("Tên công việc")}
                value={title}
                onChangeText={onTitleChange}
                placeholder={uiCopy("Ví dụ: Hoàn thiện thiết kế")}
                editable={!saving}
              />
            </View>
            <View style={styles.assigneePicker}>
              <Text style={styles.fieldLabel}>{uiCopy("Phân công")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${uiCopy("Phân công")}, ${assigneeName}`}
                accessibilityState={{ expanded: pickerOpen }}
                disabled={saving}
                onPress={() => setPickerOpen((current) => !current)}
                style={[
                  styles.assigneeSelectButton,
                  pickerOpen && styles.assigneeSelectButtonOpen,
                ]}
              >
                <View
                  style={[
                    styles.assigneeOptionAvatar,
                    selectedAssignee && styles.assigneeOptionAvatarSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.assigneeOptionAvatarText,
                      selectedAssignee &&
                        styles.assigneeOptionAvatarTextSelected,
                    ]}
                  >
                    {selectedAssignee
                      ? selectedAssignee.name
                          .trim()
                          .charAt(0)
                          .toLocaleUpperCase("vi") || "?"
                      : "—"}
                  </Text>
                </View>
                <View style={styles.assigneeSelectCopy}>
                  <Text style={styles.assigneeSelectName}>
                    {assigneeName}
                  </Text>
                  <Text style={styles.assigneeSelectHint} numberOfLines={1}>
                    {selectedAssignee?.email || uiCopy("Chọn một thành viên phụ trách")}
                  </Text>
                </View>
                <Text style={styles.assigneeSelectChevron}>
                  {pickerOpen ? "⌃" : "⌄"}
                </Text>
              </Pressable>
              {pickerOpen && (
                <View style={styles.assigneeDropdown}>
                  <View style={styles.assigneeSearchBox}>
                    <Text style={styles.assigneeSearchIcon}>⌕</Text>
                    <TextInput
                      accessibilityLabel={uiCopy("Tìm kiếm thành viên")}
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!saving}
                      onChangeText={setSearch}
                      placeholder={uiCopy("Tìm theo tên hoặc email...")}
                      placeholderTextColor="#94A3B8"
                      returnKeyType="search"
                      style={styles.assigneeSearchInput}
                      value={search}
                    />
                    {!!search && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={uiCopy("Xóa nội dung tìm kiếm thành viên")}
                        hitSlop={8}
                        onPress={() => setSearch("")}
                        style={styles.assigneeSearchClear}
                      >
                        <Text style={styles.assigneeSearchClearText}>{uiCopy("×")}</Text>
                      </Pressable>
                    )}
                  </View>
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                    style={styles.assigneeOptions}
                  >
                    {filteredMembers.map((member) => {
                      const selected = assigneeId === member._id;
                      const role =
                        project.kind === "hierarchical"
                          ? taskAssigneeRole(project, member)
                          : null;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          key={member._id}
                          onPress={() => selectAssignee(member._id)}
                          style={[
                            styles.assigneeOption,
                            selected && styles.assigneeOptionActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.assigneeOptionAvatar,
                              selected && styles.assigneeOptionAvatarSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.assigneeOptionAvatarText,
                                selected &&
                                  styles.assigneeOptionAvatarTextSelected,
                              ]}
                            >
                              {member.name
                                .trim()
                                .charAt(0)
                                .toLocaleUpperCase("vi") || "?"}
                            </Text>
                          </View>
                          <View style={styles.assigneeOptionCopy}>
                            <View style={styles.assigneeOptionNameRow}>
                              <Text style={styles.assigneeOptionName}>
                                {member.name}
                              </Text>
                              {member._id === currentUserId && (
                                <View style={styles.meBadge}>
                                  <Text style={styles.meBadgeText}>{uiCopy("BẠN")}</Text>
                                </View>
                              )}
                              {role && (
                                <View
                                  style={[
                                    styles.assigneeRoleBadge,
                                    role === "DIRECTOR"
                                      ? styles.assigneeRoleDirector
                                      : role === "MANAGER"
                                        ? styles.assigneeRoleManager
                                        : styles.assigneeRoleMember,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.assigneeRoleBadgeText,
                                      role === "DIRECTOR"
                                        ? styles.assigneeRoleDirectorText
                                        : role === "MANAGER"
                                          ? styles.assigneeRoleManagerText
                                          : styles.assigneeRoleMemberText,
                                    ]}
                                  >
                                    {uiCopy(roleLabels[role])}
                                  </Text>
                                </View>
                              )}
                            </View>
                            {!!member.email && (
                              <Text
                                numberOfLines={1}
                                style={styles.assigneeOptionEmail}
                              >
                                {member.email}
                              </Text>
                            )}
                          </View>
                          {selected && (
                            <Text style={styles.assigneeOptionCheck}>✓</Text>
                          )}
                        </Pressable>
                      );
                    })}
                    {!filteredMembers.length && !!search.trim() && (
                      <View style={styles.assigneeEmpty}>
                        <Text style={styles.muted}>{uiCopy("Không tìm thấy thành viên phù hợp.")}
                        </Text>
                      </View>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => selectAssignee("")}
                      style={[
                        styles.assigneeOption,
                        !assigneeId && styles.assigneeOptionActive,
                      ]}
                    >
                      <View style={styles.assigneeOptionAvatar}>
                        <Text style={styles.assigneeOptionAvatarText}>—</Text>
                      </View>
                      <View style={styles.assigneeOptionCopy}>
                        <Text style={styles.assigneeOptionName}>{uiCopy("Chưa phân công")}
                        </Text>
                        <Text style={styles.assigneeOptionEmail}>{uiCopy("Có thể giao cho thành viên sau")}
                        </Text>
                      </View>
                      {!assigneeId && (
                        <Text style={styles.assigneeOptionCheck}>✓</Text>
                      )}
                    </Pressable>
                  </ScrollView>
                </View>
              )}
            </View>
            <NativeDateTimeField
              label={uiCopy("Bắt đầu")}
              value={startsAt}
              onChange={onStartsAtChange}
              disabled={saving}
            />
            <NativeDateTimeField
              label={uiCopy("Kết thúc (deadline)")}
              value={dueAt}
              onChange={onDueAtChange}
              minimumDate={parsedDateOrUndefined(startsAt)}
              disabled={saving}
            />
            <View style={styles.taskEditorField}>
              <Text style={styles.fieldLabel}>{uiCopy("Mô tả")}</Text>
              <TextField
                label={uiCopy("Mô tả")}
                value={description}
                onChangeText={onDescriptionChange}
                placeholder={uiCopy("Nội dung cần thực hiện")}
                multiline
                editable={!saving}
              />
            </View>
            <TaskDetailsFields {...details} disabled={saving} />
            {visible && <TaskWorkloadHint project={project} tasks={tasks} assigneeId={assigneeId} startsAt={parsedDateOrUndefined(startsAt)} dueAt={parsedDateOrUndefined(dueAt)}
              editTask={editTask} estimate={estimate} />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: advancedExpanded, disabled: advancedLocked }}
              disabled={advancedLocked}
              onPress={() => setAdvancedOpen(!advancedExpanded)}
              style={({ pressed }) => [styles.taskEditorAdvancedToggle, pressed && styles.pressed]}
            >
              <Text style={styles.taskEditorAdvancedTitle}>{t("Lập kế hoạch nâng cao", "Advanced planning")}</Text>
              <Icon name={advancedExpanded ? "chevron-up" : "chevron-down"} size={18} />
            </Pressable>
            {advancedExpanded && <>
              <View style={styles.taskEditorField}>
                <Text style={styles.fieldLabel}>{uiCopy("Thời lượng ước tính (giờ)")}</Text>
                <TextField label={uiCopy("Thời lượng ước tính (giờ)")} value={estimate} onChangeText={onEstimateChange}
                  placeholder={uiCopy("Ví dụ 1,5 · có thể để trống")} inputMode="decimal" editable={!saving} />
              </View>
              {visible && (canAddDependencies || dependencies.length > 0) && (
                <TaskDependenciesEditor
                  key={editTask?._id ?? "new"}
                  tasks={tasks}
                  taskId={editTask?._id}
                  value={dependencies}
                  disabled={saving}
                  canAdd={canAddDependencies}
                  onChange={onDependenciesChange}
                  onEditingChange={setEditingDependency}
                />
              )}
            </>}
          </TaskEditorScroll>}
          {!!schedulePreview?.issues.length && <Text accessibilityLiveRegion="polite" style={styles.taskScheduleError}>{uiCopy("Cần sửa") + " "}{schedulePreview.issues.length} {uiCopy("lỗi lịch trước khi áp dụng.")}
          </Text>}
          <SafeAreaView edges={["bottom"]} style={[styles.modalActions, styles.taskEditorFooter]}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={close}
              style={[styles.modalActionButton, styles.modalCancelButton, saving && styles.disabled]}
            >
              <Text style={styles.modalCancelText}>{schedulePreview ? (scheduleFocus ? (isLargeScreen ? uiCopy("Bỏ chọn") : uiCopy("Về tổng quan")) : uiCopy("Sửa việc gốc")) : uiCopy("Hủy")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saveDisabled}
              onPress={save}
              style={[styles.modalActionButton, styles.modalCreateButton, saveDisabled && styles.disabled]}
            >
              <Text style={styles.buttonText}>
                {saving ? (scheduleChanged && !schedulePreview ? uiCopy("Đang tính…") : uiCopy("Đang lưu…")) : action}
              </Text>
            </Pressable>
          </SafeAreaView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </DialogModal>
  );
}

export default memo(TaskEditor);
