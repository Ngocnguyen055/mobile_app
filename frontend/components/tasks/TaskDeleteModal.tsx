import { useUiCopy } from "../../services/language.ts";
import { Modal, Text, View } from "react-native";
import { styles as s } from "../../styles/projectManagement.ts";
import type { Task } from "../../types/api.ts";
import ProjectConfirmationDialog from "../projects/ProjectConfirmationDialog.tsx";

type Props = {
  task: Task;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function TaskDeleteModal({ task, onCancel, onConfirm }: Props) {
  const uiCopy = useUiCopy();
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={[s.overlay, s.confirmationOverlay]}>
        <ProjectConfirmationDialog
          title={uiCopy("Xóa công việc?")}
          confirmLabel={uiCopy("Xóa")}
          destructive
          onCancel={onCancel}
          onConfirm={onConfirm}
        >
          <View style={s.confirmationDeleteSubject}>
            <Text style={s.strong}>{task.title}</Text>
          </View>
        </ProjectConfirmationDialog>
      </View>
    </Modal>
  );
}
