import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Image, Modal, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { colors } from "../../styles/theme.ts";
import { styles } from "../../styles/app.ts";
import Button from "./Button.tsx";
import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

export type PreviewFile = { userId: string; uri: string; name: string; mime: string };

export default function AttachmentPreview({ file, onClose }: { file: PreviewFile; onClose: () => void }) {
  const uiCopy = useUiCopy();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [imageFailed, setImageFailed] = useState(false);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const name = file.name.replace(/[\\/\u0000-\u001f]/g, "_").replace(/^\.+/, "") || "DayMate";
    try {
      if (Platform.OS === "android") {
        const storage = FileSystem.StorageAccessFramework;
        const folder = await storage.requestDirectoryPermissionsAsync();
        if (!folder.granted) return;
        const data = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
        const target = await storage.createFileAsync(folder.directoryUri, name, file.mime || "application/octet-stream");
        try {
          await storage.writeAsStringAsync(target, data, { encoding: FileSystem.EncodingType.Base64 });
        } catch (error) {
          await storage.deleteAsync(target, { idempotent: true }).catch(() => {});
          throw error;
        }
        setMessage(uiCopy("Đã lưu tệp vào thư mục bạn chọn."));
      } else {
        if (!FileSystem.cacheDirectory || !await Sharing.isAvailableAsync()) throw new Error(uiCopy("Thiết bị chưa hỗ trợ lưu tệp."));
        const folder = `${FileSystem.cacheDirectory}daymate-export/`;
        await FileSystem.makeDirectoryAsync(folder, { intermediates: true });
        const target = folder + encodeURIComponent(name);
        await FileSystem.deleteAsync(target, { idempotent: true });
        await FileSystem.copyAsync({ from: file.uri, to: target });
        await Sharing.shareAsync(target, { mimeType: file.mime });
      }
    } catch {
      setMessage(uiCopy("Chưa lưu được tệp. Hãy thử lại hoặc chọn thư mục khác."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.page}>
        <View style={s.toolbar}>
          <IconButton icon="x" label={uiCopy("Đóng bản xem trước")} onPress={onClose} />
          <Text style={[styles.strong, s.title]} numberOfLines={2}>{file.name}</Text>
          <Button label={busy ? uiCopy("Đang lưu…") : Platform.OS === "android" ? uiCopy("Tải xuống") : uiCopy("Lưu tệp…")}
            disabled={busy} onPress={() => void save()} />
        </View>
        {file.mime.startsWith("image/") && !imageFailed
          ? <Image source={{ uri: file.uri }} resizeMode="contain" style={s.image} onError={() => setImageFailed(true)} accessibilityLabel={file.name} />
          : <View style={s.details}>
              <Icon name="file" size={40} color={colors.primaryDark} />
              <Text style={styles.strong}>{file.name}</Text>
              <Text style={styles.muted}>{imageFailed ? uiCopy("Ảnh này không mở được trên thiết bị.") : uiCopy("Tải tệp để mở bằng ứng dụng phù hợp.")}</Text>
            </View>}
        {!!message && <Text style={s.feedback} accessibilityLiveRegion="polite">{message}</Text>}
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  toolbar: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { flex: 1 },
  image: { flex: 1, width: "100%" },
  details: { flex: 1, justifyContent: "center", alignItems: "center", gap: 10, padding: 20 },
  feedback: { padding: 14, textAlign: "center", color: colors.text },
});
