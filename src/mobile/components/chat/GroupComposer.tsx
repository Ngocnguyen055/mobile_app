import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
} from "react-native";
import { projectChannelLabel, type ChatGroup } from "../../domain/chat.ts";
import { styles } from "../../styles/app.ts";
import Icon from "../ui/Icon.tsx";
import { useLanguage } from "../../services/language.ts";
import { useDialog } from "../ui/DialogProvider.tsx";
import { colors } from "../../styles/theme.ts";
type GroupComposerProps = {
  group: ChatGroup;
  body: string;
  uploading: boolean;
  onBodyChange: (value: string) => void;
  onSend: () => void;
  onAttach: () => void;
  onCreateTask?: () => void;
};

export default function GroupComposer({
  group,
  body,
  uploading,
  onBodyChange,
  onSend,
  onAttach,
  onCreateTask,
}: GroupComposerProps) {
  const { language, t } = useLanguage();
  const { show } = useDialog();
  const channel = projectChannelLabel(group, language);
  const canSend = !!body.trim() && !uploading;
  const attachLabel = t("Đính kèm ảnh hoặc tài liệu", "Attach an image or file");
  const openActions = () => {
    if (!onCreateTask) { onAttach(); return; }
    show(t("Thêm vào kênh", "Add to channel"), undefined, [
      { text: attachLabel, onPress: onAttach },
      { text: t("Tạo công việc", "Create task"), onPress: onCreateTask },
      { text: t("Đóng", "Close"), style: "cancel" },
    ]);
  };
  return (
    <View style={styles.chatComposer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={onCreateTask ? t("Thêm vào kênh", "Add to channel") : attachLabel}
        disabled={uploading}
        onPress={openActions}
        style={[styles.chatAttachmentButton, uploading && styles.disabled]}
      >
        {uploading
          ? <ActivityIndicator color={colors.primaryDark} />
          : <Icon name={onCreateTask ? "plus" : "paperclip"} color={colors.primaryDark} size={21} />}
      </Pressable>
      <TextInput
        accessibilityLabel={t(`Tin nhắn gửi nhóm ${channel}`, `Message to ${channel}`)}
        editable={!uploading}
        maxLength={4000}
        multiline
        onChangeText={onBodyChange}
        placeholder={t(`Nhắn vào #${channel}`, `Message #${channel}`)}
        placeholderTextColor={colors.textSoft}
        style={styles.chatComposerInput}
        value={body}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("Gửi tin nhắn nhóm", "Send channel message")}
        disabled={!canSend}
        onPress={onSend}
        style={({ pressed }) => [styles.chatSendButton, !canSend && styles.disabledButton, pressed && styles.pressed]}
      >
        <Icon name="send" color={canSend ? colors.onWorkspace : colors.textSoft} size={18} />
      </Pressable>
    </View>
  );
}
