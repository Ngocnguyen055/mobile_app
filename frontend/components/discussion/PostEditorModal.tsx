import FormScrollView from "../ui/FormScrollView.tsx";
import KeyboardFrame from "../ui/KeyboardFrame.tsx";
import { useUiCopy } from "../../services/language.ts";
import { Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { useDiscussion } from "../../hooks/useDiscussion.ts";
import { styles as s } from "../../styles/discussion.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import Button from "../ui/Button.tsx";
import { DialogModal } from "../ui/DialogProvider.tsx";
import DraftInput from "../ui/DraftInput.tsx";

const isImage = (file: { name: string; mimeType?: string }) =>
  file.mimeType?.startsWith("image/") || /\.(?:jpe?g|png|webp|gif)$/i.test(file.name);

export default function PostEditorModal({ controller, projectName }: {
  controller: ReturnType<typeof useDiscussion>;
  projectName: string;
}) {
  const uiCopy = useUiCopy();
  const {
    title, setTitle, body, setBody, editing, files, setFiles, editorVisible,
    editorError, setEditorError, busy, run, reset, pickFiles, savePost, postReady,
  } = controller;
  const close = () => { if (!busy) reset(); };

  return (
    <DialogModal animationType="slide" visible={editorVisible} onRequestClose={close}>
      <SafeAreaView style={s.editorPage}>
        <KeyboardFrame style={s.editorPage}>
          <View style={s.editorHeader}>
            <IconButton icon="x" label={uiCopy("Đóng")} onPress={close} />
            <View style={s.feedHeaderCopy}>
              <Text accessibilityRole="header" style={s.editorTitle}>{editing ? uiCopy("Sửa bài") : uiCopy("Viết bài")}</Text>
              <Text style={s.muted} numberOfLines={1}>{projectName}</Text>
            </View>
            <Button label={busy ? uiCopy("Đang lưu…") : editing ? uiCopy("Lưu") : uiCopy("Đăng")} disabled={busy || !postReady} onPress={() => void run(savePost)} />
          </View>
          <FormScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.editorContent}>
            {!!editorError && <View style={s.editorErrorBox}><Text accessibilityLiveRegion="polite" style={s.editorError}>{editorError}</Text></View>}
            <DraftInput key={editing?._id ?? "new-title"} accessibilityLabel={uiCopy("Tiêu đề")} editable={!busy} style={s.editorHeadline} initialValue={title}
              onChangeText={(value) => { setTitle(value); setEditorError(""); }}
              placeholder={uiCopy("Tiêu đề")} placeholderTextColor={colors.textSoft} maxLength={120} />
            <DraftInput key={editing?._id ?? "new-body"} accessibilityLabel={uiCopy("Nội dung bài")} editable={!busy} style={s.postBodyInput} initialValue={body}
              onChangeText={(value) => { setBody(value); setEditorError(""); }}
              multiline textAlignVertical="top" placeholder={uiCopy("Viết nội dung bài…")} placeholderTextColor={colors.textSoft} maxLength={5000} />
            <View style={s.mediaGrid}>
              {files.filter(isImage).map((file) => (
                <View key={file.uri} style={s.editorMedia}>
                  <Image source={{ uri: file.uri }} accessibilityLabel={file.name} resizeMode="cover" style={s.mediaImage} />
                  <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Bỏ ảnh {0}", file.name)} disabled={busy}
                    style={s.removePreview} onPress={() => setFiles((current) => current.filter((item) => item.uri !== file.uri))}>
                    <Icon name="x" color={colors.onWorkspace} size={17} />
                  </Pressable>
                </View>
              ))}
            </View>
            {files.filter((file) => !isImage(file)).map((file) => (
              <View key={file.uri} style={s.selectedFile}>
                <Icon name="file-text" size={20} />
                <Text style={s.fileText} numberOfLines={2}>{file.name} · {Math.ceil((file.size || 0) / 1024)} KiB</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Bỏ tệp {0}", file.name)} disabled={busy}
                  style={s.fileRemove} onPress={() => setFiles((current) => current.filter((item) => item.uri !== file.uri))}>
                  <Icon name="x" color={colors.dangerDark} size={17} />
                </Pressable>
              </View>
            ))}
          </FormScrollView>
          {!editing && <View style={s.editorFooter}>
            <Pressable accessibilityRole="button" disabled={busy || files.length >= 3}
              style={[s.attachmentButton, (busy || files.length >= 3) && s.disabled]} onPress={() => void run(pickFiles, false)}>
              <Icon name="paperclip" color={colors.primaryDark} size={20} />
              <Text style={s.attachmentTitle}>{uiCopy("Thêm ảnh hoặc tệp")}</Text>
            </Pressable>
            <Text style={s.muted}>{files.length}{uiCopy("/3 tệp")}</Text>
          </View>}
        </KeyboardFrame>
      </SafeAreaView>
    </DialogModal>
  );
}
