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
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={[s.overlay, s.confirmationOverlay]}>
        <ProjectConfirmationDialog
          title="Xóa công việc?"
          confirmLabel="Xóa"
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
