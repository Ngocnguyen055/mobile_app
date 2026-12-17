import { useUiCopy } from "../../services/language.ts";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import { Action } from "./ManagementControls.tsx";
import ProjectConfirmationDialog from "./ProjectConfirmationDialog.tsx";

type Props = {
  controller: ReturnType<typeof useProjectManagement>;
};

export default function ManagerAppointmentModal({ controller }: Props) {
  const uiCopy = useUiCopy();
  const {
    appoint,
    children,
    managerAppointment,
    appointmentError,
    busy,
    requestManagerAppointment,
    confirmManagerAppointment,
    closeManagerAppointment,
  } = controller;
  const errorNotice = appointmentError ? (
    <View style={s.memberErrorBox} accessibilityLiveRegion="polite">
      <Text style={s.memberErrorText}>{appointmentError}</Text>
    </View>
  ) : null;

  return (
    <Modal
      visible={!!(appoint || managerAppointment)}
      transparent
      animationType="fade"
      onRequestClose={closeManagerAppointment}
    >
      <View style={[s.overlay, managerAppointment && s.confirmationOverlay]}>
        {managerAppointment ? (
          <ProjectConfirmationDialog
            title={uiCopy("Thay người phụ trách?")}
            subtitle={managerAppointment.target.name}
            confirmLabel={busy ? uiCopy("Đang lưu…") : uiCopy("Xác nhận")}
            busy={busy}
            onCancel={closeManagerAppointment}
            onConfirm={() => void confirmManagerAppointment()}
          >
            <View style={s.confirmationPeople}>
              <View style={s.confirmationPerson}>
                <Text style={s.muted}>{uiCopy("Hiện tại")}</Text>
                <Text style={s.strong}>{managerAppointment.currentManagerName}</Text>
              </View>
              <Text style={s.confirmationArrow} importantForAccessibility="no">→</Text>
              <View style={s.confirmationPerson}>
                <Text style={s.muted}>{uiCopy("Thay bằng")}</Text>
                <Text style={[s.strong, s.confirmationNewName]}>
                  {managerAppointment.member.name}
                </Text>
              </View>
            </View>
            {errorNotice}
          </ProjectConfirmationDialog>
        ) : (
          <View style={s.modal} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={s.modalContent}>
              <Text style={s.heading}>{uiCopy("Bổ nhiệm") + " "}{appoint?.name} {uiCopy("làm người phụ trách")}
              </Text>
              <Text style={s.muted}>{uiCopy("Chọn dự án con. Người phụ trách sẽ được thêm vào dự án và có quyền quản lý công việc.")}
              </Text>
              {errorNotice}
              {appoint && children.map((child) => {
                const disabled =
                  busy || child.archived || child.managerId === appoint._id;
                return (
                  <Pressable
                    key={child._id}
                    accessibilityRole="button"
                    disabled={disabled}
                    onPress={() => void requestManagerAppointment(child, appoint)}
                    style={[s.card, disabled && s.disabled]}
                  >
                    <Text style={s.strong}>{child.name}</Text>
                    <Text style={s.muted}>
                      {child.manager?.name
                        ? uiCopy("Hiện tại: {0}", child.manager.name)
                        : child.managerId
                          ? uiCopy("Đã có người phụ trách")
                          : uiCopy("Chưa có người phụ trách")}
                      {child.archived ? uiCopy(" · Đã lưu trữ") : ""}
                    </Text>
                  </Pressable>
                );
              })}
              <Action title={uiCopy("Hủy")} disabled={busy} onPress={closeManagerAppointment} />
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}
