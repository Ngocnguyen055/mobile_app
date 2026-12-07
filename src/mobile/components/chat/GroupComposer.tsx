import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
} from "react-native";
import type { ChatGroup } from "../../domain/chat.ts";
import { styles } from "../../styles/app.ts";
import Icon from "../ui/Icon.tsx";
import { colors } from "../../styles/theme.ts";
type GroupComposerProps = {
  group: ChatGroup;
  body: string;
  uploading: boolean;
  onBodyChange: (value: string) => void;
  onSend: () => void;
  onAttach: () => void;
};

export default function GroupComposer({
  group,
  body,
  uploading,
  onBodyChange,
  onSend,
  onAttach,
}: GroupComposerProps) {
  const canSend = !!body.trim() && !uploading;
  return (
    <View style={styles.chatComposer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đính kèm ảnh hoặc tài liệu"
        disabled={uploading}
        onPress={onAttach}
        style={[styles.chatAttachmentButton, uploading && styles.disabled]}
      >
        {uploading
          ? <ActivityIndicator color={colors.primaryDark} />
          : <Icon name="paperclip" color={colors.primaryDark} size={19} />}
      </Pressable>
      <TextInput
        accessibilityLabel={`Tin nhắn gửi nhóm ${group.name}`}
        editable={!uploading}
        maxLength={4000}
        multiline
        onChangeText={onBodyChange}
        placeholder={`Nhắn vào #${group.name}`}
        placeholderTextColor={colors.textSoft}
        style={styles.chatComposerInput}
        value={body}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Gửi tin nhắn nhóm"
        disabled={!canSend}
        onPress={onSend}
        style={({ pressed }) => [styles.chatSendButton, !canSend && styles.disabled, pressed && styles.pressed]}
      >
        <Icon name="send" color={colors.onWorkspace} size={18} />
      </Pressable>
    </View>
  );
}
