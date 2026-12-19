import FormScrollView from "../ui/FormScrollView.tsx";
import KeyboardFrame from "../ui/KeyboardFrame.tsx";
import { useUiCopy } from "../../services/language.ts";
import {
  Modal,
  Text,
  View,
} from "react-native";
import { styles as s } from "../../styles/projectManagement.ts";
import MemberDropdown from "../ui/MemberDropdown.tsx";

import type { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import { Action, Picker } from "./ManagementControls.tsx";
import ManagerAppointmentModal from "./ManagerAppointmentModal.tsx";

type Props = {
  controller: ReturnType<typeof useProjectManagement>
};
export default function MemberManagementModals({ controller }: Props) {
  const uiCopy = useUiCopy();
  const {
    remove,
    setRemove,
    replacements,
    setReplacements,
    replacementCandidates,
    replacementError,
    reassign,
    setReassign,
    busy,
    members,
    requiredReplacements,
    run,
    removeMember,
  } = controller;

  return (<>
    <Modal
      visible={!!remove}
      transparent
      animationType="slide"
      onRequestClose={() => !busy && setRemove(null)}
    >
      <KeyboardFrame style={s.overlay}>
        <View style={s.modal}>
          <FormScrollView
            contentContainerStyle={s.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={s.heading}>{uiCopy("Xóa") + " "}{remove?.name} {uiCopy("khỏi dự án?")}</Text>
            <Text style={s.text}>{uiCopy("Người này sẽ mất quyền truy cập và bị loại khỏi nhóm chat. Lịch sử chat đã lưu trên thiết bị của họ vẫn còn. Khi xóa khỏi dự án tổng, thành viên cũng bị loại khỏi mọi dự án con.")}
            </Text>
            {!!replacementError && <Text style={s.memberErrorText}>{replacementError}</Text>}
            {requiredReplacements.map((managed) => (
              <View key={managed._id} style={s.card}>
                <Text style={s.strong}>{uiCopy("người phụ trách thay thế:") + " "}{managed.name}
                </Text>
                <MemberDropdown
                  users={replacementCandidates[managed._id] || []}
                  value={replacements[managed._id] || ""}
                  onChange={(id) =>
                    setReplacements((current) => ({
                      ...current,
                      [managed._id]: id,
                    }))
                  }
                  disabled={busy}
                  loading={!replacementError && !replacementCandidates[managed._id]}
                  label={uiCopy("Chọn người phụ trách thay thế cho {0}", managed.name)}
                />
                {replacementCandidates[managed._id]?.length === 0 && (
                  <Text style={s.muted}>{uiCopy("Hãy mời người thay thế vào dự án con và đợi họ chấp nhận.")}</Text>
                )}
              </View>
            ))}
            <Text style={s.strong}>{uiCopy("Công việc đang được giao")}</Text>
            <Text style={s.muted}>{uiCopy("Không chọn thì công việc chuyển thành chưa phân công. Nếu chuyển giao, người nhận phải thuộc tất cả các dự án bị ảnh hưởng; hệ thống sẽ báo lỗi nếu thiếu quyền tham gia.")}
            </Text>
            <Picker
              users={members.filter((m) => m._id !== remove?._id)}
              value={reassign}
              onChange={setReassign}
              emptyLabel={uiCopy("Chưa phân công")}
            />
            <Action
              title={busy ? uiCopy("Đang xử lý…") : uiCopy("Xác nhận xóa")}
              disabled={
                busy ||
                requiredReplacements.some((p) => !replacements[p._id])
              }
              onPress={() => void run(removeMember)}
            />
            <Action
              title={uiCopy("Hủy")}
              disabled={busy}
              onPress={() => setRemove(null)}
            />
          </FormScrollView>
        </View>
      </KeyboardFrame>
    </Modal>
    <ManagerAppointmentModal controller={controller} />
  </>);
}
