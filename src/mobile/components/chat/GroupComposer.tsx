import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { projectChannelLabel, type ChatGroup } from "../../domain/chat.ts";
import { styles } from "../../styles/app.ts";
import Icon from "../ui/Icon.tsx";
import { useLanguage } from "../../services/language.ts";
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
  const channel = projectChannelLabel(group, language);
  const canSend = !!body.trim() && !uploading;
  return (
    <View style={[styles.chatComposer, { flexDirection: "column", alignItems: "stretch", gap: 5 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("Đính kèm ảnh hoặc tài liệu", "Attach an image or file")}
        disabled={uploading}
        onPress={onAttach}
        style={[styles.chatAttachmentButton, uploading && styles.disabled]}
      >
        {uploading
          ? <ActivityIndicator color={colors.primaryDark} />
          : <Icon name="paperclip" color={colors.primaryDark} size={19} />}
      </Pressable>
      {onCreateTask && <Pressable accessibilityRole="button" onPress={onCreateTask} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40 }}>
        <Icon name="check-square" size={16} color={colors.primaryDark} />
        <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>{t("Tạo công việc", "Create task")}</Text>
      </Pressable>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 7 }}>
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
    </View>
  );
}
