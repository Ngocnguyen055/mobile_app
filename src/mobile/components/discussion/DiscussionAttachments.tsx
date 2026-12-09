import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getToken, projectDocumentUrl } from "../../services/api.ts";
import { styles as s } from "../../styles/discussion.ts";
import type { DocumentRow } from "../../types/api.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";

export default function DiscussionAttachments({ projectId, attachments, onDownload }: {
  projectId: string;
  attachments: DocumentRow[];
  onDownload: (file: DocumentRow) => void;
}) {
  const uiCopy = useUiCopy();
  const [open, setOpen] = useState<DocumentRow | null>(null);
  const images = attachments.filter((file) => file.mime.startsWith("image/"));
  const documents = attachments.filter((file) => !file.mime.startsWith("image/"));
  const source = (file: DocumentRow) => ({ uri: projectDocumentUrl(projectId, file._id), headers: { Authorization: `Bearer ${getToken()}` } });

  return <>
    {!!images.length && <View style={s.mediaGrid}>
      {images.map((file) => (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={uiCopy("Xem ảnh {0}", file.name)} key={file._id}
          style={images.length === 1 ? s.singleMedia : s.multiMedia} onPress={() => setOpen(file)}>
          <Image source={source(file)} resizeMode="cover" style={s.mediaImage} />
        </Pressable>
      ))}
    </View>}
    {documents.map((file) => <Pressable key={file._id} accessibilityRole="button" style={s.selectedFile} onPress={() => onDownload(file)}>
      <Icon name="file-text" size={20} />
      <Text style={s.fileText} numberOfLines={2}>{file.name} · {Math.ceil(file.size / 1024)} KiB</Text>
      <Icon name="download" size={19} />
    </Pressable>)}
    <Modal visible={!!open} animationType="fade" onRequestClose={() => setOpen(null)}>
      {open && <SafeAreaView style={s.imageViewer}>
        <View style={s.imageViewerBar}>
          <IconButton dark icon="x" label={uiCopy("Đóng ảnh")} onPress={() => setOpen(null)} />
          <Text style={s.viewerCaption} numberOfLines={2}>{open.name}</Text>
          <IconButton dark icon="download" label={uiCopy("Tải ảnh")} onPress={() => onDownload(open)} />
        </View>
        <Image accessibilityLabel={open.name} source={source(open)} resizeMode="contain" style={s.viewerImage} />
      </SafeAreaView>}
    </Modal>
  </>;
}
