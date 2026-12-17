import { useUiCopy } from "../../services/language.ts";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../../styles/app.ts";
import type { Project } from "../../types/api.ts";
import Icon from "../ui/Icon.tsx";
import TextField from "../ui/TextField.tsx";

type Props = {
  createVisible: boolean;
  creating: boolean;
  projectName: string;
  projectKind: Project["kind"];
  error: string;
  onCloseCreate: () => void;
  onProjectNameChange: (value: string) => void;
  onProjectKindChange: (kind: Project["kind"]) => void;
  onCreateProject: () => void;
};
export default function CreateProjectModal({
  createVisible,
  creating,
  projectName,
  projectKind,
  error,
  onCloseCreate,
  onProjectNameChange,
  onProjectKindChange,
  onCreateProject,
}: Props) {
  const uiCopy = useUiCopy();
  return (<Modal
    transparent
    animationType="slide"
    visible={createVisible}
    onRequestClose={() => !creating && onCloseCreate()}
  >
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.modalOverlay}
    >
      <Pressable
        accessibilityLabel={uiCopy("Đóng cửa sổ tạo dự án")}
        disabled={creating}
        onPress={onCloseCreate}
        style={styles.modalDismissArea}
      />
      <SafeAreaView edges={["bottom"]} style={styles.createProjectSheet} accessibilityViewIsModal>
        <View style={styles.modalHandle} />
        <View style={styles.createProjectHeader}>
          <View style={styles.modalTitleCopy}>
            <Text accessibilityRole="header" style={styles.pageTitle}>{uiCopy("Tạo dự án mới")}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiCopy("Đóng")}
            disabled={creating}
            onPress={onCloseCreate}
            style={styles.modalCloseButton}
          >
            <Icon name="x" />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.createProjectScroll} contentContainerStyle={styles.createProjectFields}>
          <Text style={styles.fieldLabel}>{uiCopy("Tên dự án")}</Text>
          <TextField
            value={projectName}
            label={uiCopy("Tên dự án")}
            onChangeText={onProjectNameChange}
            placeholder={uiCopy("Ví dụ: Đồ án tốt nghiệp")}
            editable={!creating}
          />
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.createProjectError}>{error}</Text>}
          <Text style={styles.fieldLabel}>{uiCopy("Mô hình dự án")}</Text>
          <View style={styles.projectKindGrid}>
            {(
              [
                [
                  "independent",
                  uiCopy("Dự án độc lập"),
                  uiCopy("Quản lý công việc trong một dự án"),
                ],
                [
                  "hierarchical",
                  uiCopy("Dự án tổng"),
                  uiCopy("Quản lý nhiều dự án con và xem tiến độ chung"),
                ],
              ] as const
            ).map(([kind, label, description]) => (
              <Pressable
                key={kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: projectKind === kind }}
                disabled={creating}
                onPress={() => onProjectKindChange(kind)}
                style={({ pressed }) => [
                  styles.projectKindOption,
                  pressed && styles.pressed,
                  kind === projectKind && styles.projectKindOptionActive,
                ]}
              >
                <Text
                  style={[
                    styles.projectKindTitle,
                    kind === projectKind && styles.activeTabText,
                  ]}
                >
                  {kind === projectKind ? "✓ " : ""}
                  {label}
                </Text>
                <Text style={styles.projectKindDescription}>
                  {description}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <View style={styles.modalActions}>
          <Pressable
            accessibilityRole="button"
            disabled={creating}
            onPress={onCloseCreate}
            style={[
              styles.modalActionButton,
              styles.modalCancelButton,
              creating && styles.disabled,
            ]}
          >
            <Text style={styles.modalCancelText}>{uiCopy("Hủy")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={creating || !projectName.trim()}
            onPress={onCreateProject}
            style={[
              styles.modalActionButton,
              styles.modalCreateButton,
              (creating || !projectName.trim()) && styles.disabled,
            ]}
          >
            <Text style={styles.buttonText}>
              {creating ? uiCopy("Đang tạo…") : uiCopy("Tạo dự án")}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>
  );
}
