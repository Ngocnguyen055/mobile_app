import { useUiCopy } from "../../services/language.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { memo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type {
  ChatAttachment,
  StoredMessage,
} from "../../domain/chat.ts";
import { type ChatContact } from "../../services/api.ts";
import { directMessagesForContact } from "../../domain/directChatPolicy.ts";
import { styles } from "../../styles/app.ts";
import Button from "../ui/Button.tsx";
import CachedChatImage from "./CachedChatImage.tsx";
import { DialogModal } from "../ui/DialogProvider.tsx";

type DirectInfoModalProps = {
  contact: ChatContact;
  currentUserId: string;
  messages: StoredMessage[];
  visible: boolean;
  blocked: boolean;
  onClose: () => void;
  onDownload: (attachment: ChatAttachment) => void;
  onToggleBlock: () => void;
  onDeleteConversation: () => void;
};

function DirectInfoModal({
  contact,
  currentUserId,
  messages,
  visible,
  blocked,
  onClose,
  onDownload,
  onToggleBlock,
  onDeleteConversation,
}: DirectInfoModalProps) {
  const uiCopy = useUiCopy();
  const attachments = directMessagesForContact(
    messages,
    currentUserId,
    contact.id,
  )
    .flatMap((row) => row.message.attachments || [])
    .filter(
      (attachment, index, rows) =>
        rows.findIndex((item) => item.id === attachment.id) === index,
    );
  const images = attachments.filter((attachment) =>
    attachment.mime.startsWith("image/"),
  );
  const files = attachments.filter(
    (attachment) => !attachment.mime.startsWith("image/"),
  );

  return (
    <DialogModal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={styles.chatInfoOverlay}>
        <Pressable
          accessibilityLabel={uiCopy("Đóng thông tin cuộc trò chuyện")}
          onPress={onClose}
          style={styles.chatInfoBackdrop}
        />
        <SafeAreaView edges={["bottom"]} style={styles.chatInfoSheet}>
          <View style={styles.chatInfoHandle} />
          <View style={styles.chatInfoHeader}>
            <View style={styles.contactText}>
              <Text style={styles.contextTitle}>{contact.name}</Text>
              <Text style={styles.contextSubtitle}>{contact.email}</Text>
            </View>
            <IconButton icon="x" label={uiCopy("Đóng thông tin")} onPress={onClose} />
          </View>
          <ScrollView
            contentContainerStyle={styles.chatInfoContent}
            nestedScrollEnabled
          >
            <Text style={styles.heading}>{uiCopy("Ảnh đã gửi")}</Text>
            {!images.length && (
              <Text style={styles.muted}>{uiCopy("Chưa có ảnh trong cuộc trò chuyện.")}
              </Text>
            )}
            {!!images.length && (
              <View style={styles.chatImageGrid}>
                {images.map((attachment) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy("Mở ảnh {0}", attachment.name)}
                    key={`info-image-${attachment.id}`}
                    onPress={() => onDownload(attachment)}
                    style={styles.chatImageTile}
                  >
                    <CachedChatImage
                      attachment={attachment}
                      currentUserId={currentUserId}
                      resizeMode="cover"
                      style={styles.chatInfoImage}
                    />
                    <Text numberOfLines={1} style={styles.chatImageTileName}>
                      {attachment.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Text style={styles.heading}>{uiCopy("Tệp đã gửi")}</Text>
            {!files.length && (
              <Text style={styles.muted}>{uiCopy("Chưa có tệp trong cuộc trò chuyện.")}
              </Text>
            )}
            {files.map((attachment) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiCopy("Tải tệp {0}", attachment.name)}
                key={`info-file-${attachment.id}`}
                onPress={() => onDownload(attachment)}
                style={styles.chatInfoFile}
              >
                <Icon name="file-text" size={19} />
                <View style={styles.contactText}>
                  <Text numberOfLines={2} style={styles.attachmentName}>
                    {attachment.name}
                  </Text>
                  <Text style={styles.muted}>
                    {Math.ceil(attachment.size / 1024)} KiB
                  </Text>
                </View>
                <Text style={styles.openConversationIcon}>↓</Text>
              </Pressable>
            ))}
            <View style={styles.chatInfoActions}>
              <Button
                label={blocked ? uiCopy("Bỏ chặn người dùng") : uiCopy("Chặn người dùng")}
                onPress={onToggleBlock}
                secondary
              />
              <Pressable
                accessibilityRole="button"
                onPress={onDeleteConversation}
                style={styles.deleteConversationButton}
              >
                <Text style={styles.deleteConversationText}>{uiCopy("Xóa đoạn chat")}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </DialogModal>
  );
}

export default memo(DirectInfoModal);
