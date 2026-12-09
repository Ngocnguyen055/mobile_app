import { useUiCopy } from "../../services/language.ts";
import {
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
import { colors } from "../../styles/theme.ts";
import SegmentedControl from "../ui/SegmentedControl.tsx";
import { styles } from "../../styles/calendar.ts";
import {
  formatViDate,
  parseViDateTime
} from "../../utils/calendar.ts";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import ReminderSelect from "../ui/ReminderSelect.tsx";

import type { useCalendarEventEditor } from "../../hooks/useCalendarEventEditor.ts";
function parsedDateOrUndefined(value: string) {
  try {
    return parseViDateTime(value);
  } catch {
    return undefined;
  }
}

const itemKinds = [["event", "Sự kiện"], ["project_deadline", "Mốc deadline"]] as const;

type Props = {
  editor: ReturnType<typeof useCalendarEventEditor>;
  selectedDay: Date
};
export default function EventEditorModal({ editor, selectedDay }: Props) {
  const uiCopy = useUiCopy();
  const {
    editing,
    inProject,
    kind,
    setKind,
    note,
    setNote,
    location,
    setLocation,
    editorVisible,
    title,
    setTitle,
    startsAt,
    setStartsAt,
    endsAt,
    setEndsAt,
    allDay,
    setAllDay,
    eventOffsets,
    setEventOffsets,
    saving,
    editorError,
    submit,
    closeEditor,
  } = editor;
  const deadline = kind === "project_deadline";
  const fromGoogle = editing?.source === "google";
  const itemName = deadline ? uiCopy("mốc deadline") : uiCopy("sự kiện");
  return (<Modal
    animationType="slide"
    hardwareAccelerated
    onRequestClose={closeEditor}
    statusBarTranslucent
    transparent
    visible={editorVisible}
  >
    <KeyboardAvoidingView
      style={styles.modalBackdrop}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.modalSheet} accessibilityViewIsModal>
        <View style={styles.modalHandle} />
        <View style={styles.modalHeader}>
          <View style={styles.modalHeading}>
            <Text accessibilityRole="header" style={styles.editorTitle}>
              {(editing ? uiCopy("Sửa ") : uiCopy("Thêm ")) + itemName}
            </Text>
            <Text style={styles.modalSubtitle}>
              {fromGoogle ? uiCopy("Lưu thay đổi vào Google Calendar") : editing
                ? uiCopy("Cập nhật nội dung và thời gian") : uiCopy("Ngày {0}", formatViDate(selectedDay))}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={uiCopy("Đóng biểu mẫu sự kiện")}
            accessibilityRole="button"
            disabled={saving}
            hitSlop={8}
            onPress={closeEditor}
            style={styles.closeButton}
          >
            <Text style={styles.closeButtonText}>{uiCopy("×")}</Text>
          </Pressable>
        </View>

        {!!editorError && (
          <View style={styles.editorErrorBox}>
            <Text accessibilityRole="alert" style={styles.editorError}>
              {editorError}
            </Text>
          </View>
        )}

        <ScrollView
          style={styles.modalScroll}
          contentContainerStyle={styles.modalContent}
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {inProject && (
            <SegmentedControl label={uiCopy("Loại mục trong lịch")} options={itemKinds} value={kind} onChange={(value) => { if (!saving) setKind(value); }} />
          )}
          <Text style={styles.fieldLabel}>{deadline ? uiCopy("Tên mốc deadline") : uiCopy("Nội dung sự kiện")}</Text>
          <TextInput
            accessibilityLabel={deadline ? uiCopy("Tên mốc deadline") : uiCopy("Nội dung sự kiện")}
            value={title}
            onChangeText={setTitle}
            placeholder={deadline ? uiCopy("Ví dụ: Nộp bản báo cáo") : uiCopy("Nhập nội dung sự kiện")}
            maxLength={120}
            editable={!saving}
            placeholderTextColor={colors.textSoft}
            style={styles.input}
            keyboardType="default"
            autoCapitalize="sentences"
            autoCorrect
            spellCheck
          />
          <NativeDateTimeField
            label={deadline ? uiCopy("Hạn chót") : uiCopy("Bắt đầu")}
            value={startsAt}
            onChange={setStartsAt}
            dateOnly={!deadline && allDay}
          />
          {!deadline && (
            <>
              <NativeDateTimeField
                label={uiCopy("Kết thúc")}
                value={endsAt}
                onChange={setEndsAt}
                dateOnly={allDay}
                minimumDate={parsedDateOrUndefined(startsAt)}
              />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: allDay }}
                onPress={() => setAllDay((value) => !value)}
                style={[
                  styles.chip,
                  styles.singleChip,
                  allDay && styles.activeChip,
                ]}
              >
                <Text
                  style={[styles.chipText, allDay && styles.activeChipText]}
                >
                  {allDay ? "☑" : "☐"} {uiCopy("Cả ngày")}
                </Text>
              </Pressable>
              {allDay && (
                <Text style={styles.muted}>{uiCopy("Giờ được lưu thành 00:00; ngày kết thúc là ngày kế tiếp.")}
                </Text>
              )}
            </>
          )}

          {!deadline && (
            <>
              <Text style={styles.fieldLabel}>{uiCopy("Địa điểm")}</Text>
              <TextInput
                accessibilityLabel={uiCopy("Địa điểm")}
                placeholder={uiCopy("Ví dụ: Phòng B204")}
                placeholderTextColor={colors.textSoft}
                value={location}
                onChangeText={setLocation}
                style={styles.input}
                maxLength={250}
                editable={!saving}
              />
            </>
          )}

          {!fromGoogle && (
            <>
              <Text style={styles.fieldLabel}>{uiCopy("Ghi chú")}</Text>
              <TextInput
                accessibilityLabel={uiCopy("Ghi chú")}
                placeholder={uiCopy("Thêm nội dung nếu cần")}
                placeholderTextColor={colors.textSoft}
                value={note}
                onChangeText={setNote}
                style={[styles.input, styles.eventNoteInput]}
                maxLength={2000}
                multiline
                textAlignVertical="top"
                editable={!saving}
              />
              <ReminderSelect
                allowOff
                value={eventOffsets[0] ?? null}
                label={deadline ? uiCopy("Nhắc deadline cho nhóm") : uiCopy("Thời điểm thông báo")}
                zeroLabel={deadline ? uiCopy("Khi đến hạn") : undefined}
                onChange={(value) => setEventOffsets(value === null ? [] : [value])}
                disabled={saving}
              />
            </>
          )}
        </ScrollView>

        <SafeAreaView edges={["bottom"]} style={styles.modalFooter}>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={closeEditor}
            style={[
              styles.modalAction,
              styles.modalCancelAction,
              saving && styles.disabled,
            ]}
          >
            <Text style={styles.modalCancelText}>{uiCopy("Hủy")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: saving, disabled: saving }}
            disabled={saving}
            onPress={() => void submit()}
            style={[
              styles.modalAction,
              styles.modalSaveAction,
              saving && styles.disabled,
            ]}
          >
            <Text style={styles.modalSaveText}>
              {saving
                ? uiCopy("Đang lưu…")
                : editing
                  ? uiCopy("Lưu thay đổi")
                  : uiCopy("Tạo ") + itemName}
            </Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </KeyboardAvoidingView>
  </Modal>
  );
}
