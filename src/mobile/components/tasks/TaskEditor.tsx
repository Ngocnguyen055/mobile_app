import React, { memo, useEffect, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { SchedulePreview } from "../../../shared/taskSchedule.ts";

import type { Project, Task, User } from "../../services/api.ts";
import { canManageTask, roleLabels } from "../../domain/projectPolicy.ts";
import type { TaskDependencyDraft } from "../../domain/taskDependencies.ts";
import type { TaskScheduleAction } from "../../domain/taskSchedule.ts";
import { parseViDateTime } from "../../utils/calendar.ts";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import { styles } from "../../styles/app.ts";
import {
  filterTaskMembers,
  orderTaskAssignees,
  taskAssigneeRole,
} from "../../utils/taskGroups.ts";
import TextField from "../ui/TextField.tsx";
import TaskDependenciesEditor from "./TaskDependenciesEditor.tsx";
import TaskEditorScroll from "./TaskEditorScroll.tsx";
import TaskScheduleReview from "./TaskScheduleReview.tsx";

type TaskEditorProps = {
  project: Project;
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
  tasks: ReadonlyMap<string, Task>;
  dependencies: TaskDependencyDraft[];
  members: User[];
  currentUserId: string;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onStartsAtChange: (value: string) => void;
  onDueAtChange: (value: string) => void;
  onAssigneeChange: (value: string) => void;
  onDependenciesChange: (value: TaskDependencyDraft[]) => void;
  onClose: () => void;
  onDismissPreview: () => void;
  onSave: (action?: TaskScheduleAction) => void;
};

const parsedDateOrUndefined = (value: string) => {
  try {
    return parseViDateTime(value);
  } catch {
    return undefined;
  }
};

function TaskEditor({
  project,
  visible,
  saving,
  error,
  scheduleChanged,
  schedulePreview,
  editTask,
  title,
  description,
  startsAt,
  dueAt,
  assigneeId,
  tasks,
  dependencies,
  members,
  currentUserId,
  onTitleChange,
  onDescriptionChange,
  onStartsAtChange,
  onDueAtChange,
  onAssigneeChange,
  onDependenciesChange,
  onClose,
  onDismissPreview,
  onSave,
}: TaskEditorProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [editingDependency, setEditingDependency] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [scheduleFocus, setScheduleFocus] = useState<string | null>(null);
  const canAddDependencies = canManageTask(project, editTask ?? { assignee: assigneeId });
  const saveDisabled =
    saving || editingSchedule || !title.trim() || (schedulePreview ? !schedulePreview.token : !canAddDependencies && dependencies.length > 0);
  const focusSchedule = (focus: string | null) => { setEditingSchedule(false); setScheduleFocus(focus); };
  const close = schedulePreview ? (scheduleFocus ? () => focusSchedule(null) : onDismissPreview) : onClose;
  const action = schedulePreview ? (schedulePreview.moves.length ? "Áp dụng đổi lịch" : "Lưu thay đổi")
    : editTask ? (scheduleChanged ? "Xem tác động" : "Lưu thay đổi") : "Xác nhận tạo task";
  const selectedAssignee = members.find((member) => member._id === assigneeId);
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
  }, [visible, editTask?._id]);
  useEffect(() => {
    setEditingSchedule(false);
    if (!schedulePreview) setScheduleFocus(null);
  }, [schedulePreview]);

  const selectAssignee = (id: string) => {
    onAssigneeChange(id);
    setPickerOpen(false);
    setSearch("");
  };

  const save = () => {
    Keyboard.dismiss();
    const count = schedulePreview?.conflicts.length ?? 0;
    if (!count) { onSave(); return; }
    Alert.alert(`${count} khoảng trùng giờ`, "Bạn có thể giữ lịch nếu các việc làm xen kẽ được.", [
      { text: "Xem các khoảng trùng", onPress: () => focusSchedule("overlaps") },
      { text: "Giữ lịch và áp dụng", onPress: () => onSave({ acceptConflicts: true }) },
    ], { cancelable: true });
  };

  return (
    <Modal
      transparent
      animationType="slide"
      visible={visible}
      onRequestClose={() => { if (!saving) close(); }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.modalOverlay}
      >
        <Pressable
          disabled={saving}
          onPress={close}
          style={styles.modalDismissArea}
        />
        <View style={styles.taskEditorSheet}>
          <View style={styles.modalHandle} />
          <View style={styles.createProjectHeader}>
            <View style={styles.modalTitleCopy}>
              <Text style={styles.heading}>
                {schedulePreview ? (scheduleFocus === "overlaps" ? "Khoảng trùng giờ" : scheduleFocus ? "Chi tiết đổi lịch" : "Tác động khi đổi lịch") : editTask ? "Sửa công việc" : "Tạo task mới"}
              </Text>
              {!schedulePreview && <Text style={styles.muted}>Điền thông tin và chọn người phụ trách công việc.</Text>}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              disabled={saving}
              onPress={close}
              style={styles.modalCloseButton}
            >
              <Text style={styles.modalCloseText}>×</Text>
            </Pressable>
          </View>
          {!!error && <Text style={styles.error}>{error}</Text>}
          <TaskEditorScroll key={schedulePreview ? `schedule:${scheduleFocus ?? "diagram"}` : editTask?._id ?? "new"}>
            {schedulePreview ? <TaskScheduleReview preview={schedulePreview} members={members} saving={saving}
              focus={scheduleFocus} onFocus={(focus) => { if (!saving) focusSchedule(focus); }} onEditRoot={onDismissPreview}
              onEditingChange={setEditingSchedule} onVerify={(overrides) => onSave({ overrides })} /> : <>
            <Text style={styles.fieldLabel}>Tên công việc</Text>
            <TextField
              value={title}
              onChangeText={onTitleChange}
              placeholder="Ví dụ: Hoàn thiện thiết kế"
              editable={!saving}
            />
            <Text style={styles.fieldLabel}>Mô tả</Text>
            <TextField
              value={description}
              onChangeText={onDescriptionChange}
              placeholder="Nội dung cần thực hiện"
              multiline
              editable={!saving}
            />
            <NativeDateTimeField
              label="Bắt đầu"
              value={startsAt}
              onChange={onStartsAtChange}
              disabled={saving}
            />
            <NativeDateTimeField
              label="Kết thúc (deadline)"
              value={dueAt}
              onChange={onDueAtChange}
              minimumDate={parsedDateOrUndefined(startsAt)}
              disabled={saving}
            />
            <Text style={styles.fieldLabel}>Phân công</Text>
            <View style={styles.assigneePicker}>
              <Pressable
                accessibilityRole="button"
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
                    {selectedAssignee?.name || "Chưa phân công"}
                    {selectedAssignee?._id === currentUserId ? " (Bạn)" : ""}
                  </Text>
                  <Text style={styles.assigneeSelectHint} numberOfLines={1}>
                    {selectedAssignee?.email || "Chọn một thành viên phụ trách"}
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
                      accessibilityLabel="Tìm kiếm thành viên"
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!saving}
                      onChangeText={setSearch}
                      placeholder="Tìm theo tên hoặc email..."
                      placeholderTextColor="#969DB0"
                      returnKeyType="search"
                      style={styles.assigneeSearchInput}
                      value={search}
                    />
                    {!!search && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Xóa nội dung tìm kiếm thành viên"
                        hitSlop={8}
                        onPress={() => setSearch("")}
                        style={styles.assigneeSearchClear}
                      >
                        <Text style={styles.assigneeSearchClearText}>×</Text>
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
                                  <Text style={styles.meBadgeText}>BẠN</Text>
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
                                    {roleLabels[role]}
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
                        <Text style={styles.muted}>
                          Không tìm thấy thành viên phù hợp.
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
                        <Text style={styles.assigneeOptionName}>
                          Chưa phân công
                        </Text>
                        <Text style={styles.assigneeOptionEmail}>
                          Có thể giao cho thành viên sau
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
          </TaskEditorScroll>
          {!!schedulePreview?.issues.length && <Text accessibilityLiveRegion="polite" style={styles.taskScheduleError}>
            Cần sửa {schedulePreview.issues.length} lỗi lịch trước khi áp dụng.
          </Text>}
          <SafeAreaView edges={["bottom"]} style={[styles.modalActions, styles.taskEditorFooter]}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={close}
              style={[
                styles.modalActionButton,
                styles.modalCancelButton,
                saving && styles.disabled,
              ]}
            >
              <Text style={styles.modalCancelText}>{schedulePreview ? (scheduleFocus ? "Về sơ đồ" : "Sửa việc gốc") : "Hủy"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saveDisabled || editingDependency}
              onPress={save}
              style={[
                styles.modalActionButton,
                styles.modalCreateButton,
                (saveDisabled || editingDependency) && styles.disabled,
              ]}
            >
              <Text style={styles.buttonText}>
                {saving ? (scheduleChanged && !schedulePreview ? "Đang tính…" : "Đang lưu…") : action}
              </Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default memo(TaskEditor);
