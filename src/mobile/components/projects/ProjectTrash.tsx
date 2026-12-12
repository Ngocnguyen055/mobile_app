import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listTrashedProjects, restoreTrashedProject, type TrashedProject } from "../../services/api/projects.ts";
import { styles } from "../../styles/app.ts";
import { styles as management } from "../../styles/projectManagement.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import Button from "../ui/Button.tsx";
import { errorMessage } from "../../utils/errors.ts";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";

export default function ProjectTrash({ onRestored }: { onRestored: () => void }) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<TrashedProject[]>([]);
  const [error, setError] = useState("");
  const open = async () => {
    setVisible(true);
    setBusy(true);
    setError("");
    try { setRows(await listTrashedProjects()); }
    catch (cause) { setError(errorMessage(cause, uiCopy("Chưa tải được Thùng rác."))); }
    finally { setBusy(false); }
  };
  const restore = async (row: TrashedProject) => {
    if (busy) return;
    setBusy(true);
    try {
      await restoreTrashedProject(row._id);
      setRows((items) => items.filter((item) => item._id !== row._id));
      onRestored();
    } catch (cause) {
      showDialog(uiCopy("Khôi phục dự án"), errorMessage(cause, uiCopy("Chưa khôi phục được dự án.")));
    } finally { setBusy(false); }
  };
  return <>
    <IconButton icon="trash-2" label={uiCopy("Thùng rác")} onPress={() => void open()} />
    <DialogModal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
      <View style={styles.modalOverlay}>
        <Pressable style={styles.modalDismissArea} onPress={() => setVisible(false)} accessibilityLabel={uiCopy("Đóng Thùng rác")} />
        <SafeAreaView edges={["bottom"]} style={styles.createProjectSheet} accessibilityViewIsModal>
          <View style={styles.modalHandle} />
          <View style={styles.sectionHeadingRow}>
            <Text accessibilityRole="header" style={styles.projectSectionTitle}>{uiCopy("Thùng rác")}</Text>
            <IconButton icon="x" label={uiCopy("Đóng")} onPress={() => setVisible(false)} />
          </View>
          <ScrollView style={styles.createProjectScroll} contentContainerStyle={styles.createProjectFields}>
            {!!error && <Text style={styles.error}>{error}</Text>}
            {!busy && !error && !rows.length && <Text style={styles.muted}>{uiCopy("Chưa có dự án trong Thùng rác.")}</Text>}
            {busy && <Text style={styles.muted}>{uiCopy("Đang xử lý…")}</Text>}
            {rows.map((row) => (
              <View key={row._id} style={management.card}>
                <View style={styles.projectTitleRow}>
                  <Icon name={row.parentProject ? "git-branch" : "folder"} size={17} />
                  <Text style={styles.strong}>{row.name}</Text>
                </View>
                <Button label={uiCopy("Khôi phục")} icon="corner-up-left" disabled={busy} secondary onPress={() => void restore(row)} />
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </View>
    </DialogModal>
  </>;
}
