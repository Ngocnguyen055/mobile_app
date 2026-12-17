import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";

import type { ChatContact } from "../../services/api.ts";
import { canSendDirect } from "../../domain/directChatPolicy.ts";
import { styles } from "../../styles/app.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import { colors } from "../../styles/theme.ts";

type DirectComposerProps = {
  contact: ChatContact;
  body: string;
  blocked: boolean;
  sending: boolean;
  uploading: boolean;
  onJumpToLatest?: () => void;
  onBodyChange: (value: string) => void;
  onSend: () => void;
  onAttach: () => void;
};

function DirectComposer({
  contact,
  body,
  blocked,
  sending,
  uploading,
  onJumpToLatest,
  onBodyChange,
  onSend,
  onAttach,
}: DirectComposerProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const canSend = !blocked && canSendDirect(body, contact.id, sending);
  const canAttach = !blocked && !sending && !uploading;

  return (
    <>
      {onJumpToLatest && (
        <View style={styles.directNewMessages}>
          <Button label={t("Tin nhắn mới", "New messages")} icon="arrow-down" onPress={onJumpToLatest} secondary />
        </View>
      )}
      <View style={styles.chatComposer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiCopy("Gửi ảnh hoặc tệp")}
          disabled={!canAttach}
          onPress={onAttach}
          style={[styles.chatAttachmentButton, !canAttach && styles.disabled]}
        >
          {uploading
            ? <ActivityIndicator color={colors.primaryDark} />
            : <Icon name="paperclip" color={colors.primaryDark} size={19} />}
        </Pressable>
        <TextInput
          accessibilityLabel={uiCopy("Tin nhắn gửi {0}", contact.name)}
          style={styles.chatComposerInput}
          value={body}
          onChangeText={onBodyChange}
          placeholder={
            blocked
              ? uiCopy("Bạn đã chặn người dùng này")
              : uiCopy("Nhắn tin")
          }
          placeholderTextColor={colors.textSoft}
          maxLength={4000}
          editable={!sending && !blocked}
          returnKeyType="send"
          onSubmitEditing={() => {
            if (canSend) onSend();
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiCopy("Gửi tin nhắn riêng")}
          disabled={!canSend}
          onPress={onSend}
          style={({ pressed }) => [styles.chatSendButton, !canSend && styles.disabledButton, pressed && styles.pressed]}
        >
          {sending ? <ActivityIndicator color={canSend ? colors.onWorkspace : colors.textSoft} /> : <Icon name="send" color={canSend ? colors.onWorkspace : colors.textSoft} size={18} />}
        </Pressable>
      </View>
    </>
  );
}

export default memo(DirectComposer);
