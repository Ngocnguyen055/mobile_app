import KeyboardFrame from "../ui/KeyboardFrame.tsx";
import { useLanguage, useUiCopy } from "../../services/language.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  projectChannelLabel,
  type ChatAttachment,
  type ChatGroup,
  type StoredMessage,
} from "../../domain/chat.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import CachedChatImage from "./CachedChatImage.tsx";
import { DialogModal } from "../ui/DialogProvider.tsx";

type Props = {
  openedGroup: ChatGroup;
  messages: StoredMessage[];
  currentUserId: string;
  infoVisible: boolean;
  canManageGroups: boolean;
  readOnly: boolean;
  setInfoVisible: (visible: boolean) => void;
  confirmDeleteGroup: (group: ChatGroup) => void;
  onDownloadAttachment: (attachment: ChatAttachment) => void
};
export default function GroupInfoModal({
  openedGroup,
  messages,
  currentUserId,
  infoVisible,
  canManageGroups,
  readOnly,
  setInfoVisible,
  confirmDeleteGroup,
  onDownloadAttachment,
}: Props) {
  const uiCopy = useUiCopy();
  const { language } = useLanguage();
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLocaleLowerCase("vi");
  const attachmentById = new Map<string, ChatAttachment>();
  for (const { message } of [...messages].sort((a, b) => b.message.timestamp - a.message.timestamp)) {
    if (message.groupId !== openedGroup.id) continue;
    for (const attachment of message.attachments ?? [])
      attachmentById.set(attachment.id, attachment);
  }
  const attachments = [...attachmentById.values()].filter((attachment) =>
    attachment.name.toLocaleLowerCase("vi").includes(keyword),
  );
  const images = attachments.filter((attachment) =>
    attachment.mime.startsWith("image/"),
  );
  const files = attachments.filter(
    (attachment) => !attachment.mime.startsWith("image/"),
  );

  return (<DialogModal
    animationType="slide"
    onRequestClose={() => setInfoVisible(false)}
    transparent
    visible={infoVisible}
  >
    <KeyboardFrame style={styles.chatInfoOverlay}>
      <Pressable
        accessibilityLabel={uiCopy("Đóng thông tin nhóm chat")}
        onPress={() => setInfoVisible(false)}
        style={styles.chatInfoBackdrop}
      />
      <SafeAreaView edges={["bottom"]} style={styles.chatInfoSheet}>
        <View style={styles.chatInfoHandle} />
        <View style={styles.chatInfoHeader}>
          <View style={styles.contactText}>
            <Text style={styles.contextTitle}>{uiCopy("Tệp đã chia sẻ")}</Text>
            <Text style={styles.contextSubtitle}>
              # {projectChannelLabel(openedGroup, language)} · {attachmentById.size} {uiCopy("tệp")}
            </Text>
          </View>
          <IconButton icon="x" label={uiCopy("Đóng thông tin")} onPress={() => setInfoVisible(false)} />
        </View>
        <ScrollView
          contentContainerStyle={styles.chatInfoContent}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          {attachmentById.size > 0 && (
            <TextInput
              accessibilityLabel={uiCopy("Tìm tệp theo tên")}
              placeholder={uiCopy("Tìm tệp theo tên")}
              placeholderTextColor={colors.textSoft}
              value={query}
              onChangeText={setQuery}
              style={styles.input}
            />
          )}
          <Text style={styles.heading}>{uiCopy("Ảnh đã gửi")}</Text>
          {!images.length && (
            <Text style={styles.muted}>
              {keyword ? uiCopy("Không tìm thấy ảnh phù hợp.") : uiCopy("Chưa có ảnh trong kênh.")}
            </Text>
          )}
          {!!images.length && (
            <View style={styles.chatImageGrid}>
              {images.map((attachment) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={uiCopy("Mở ảnh {0}", attachment.name)}
                  key={`group-info-image-${attachment.id}`}
                  onPress={() => { setInfoVisible(false); onDownloadAttachment(attachment); }}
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
            <Text style={styles.muted}>
              {keyword ? uiCopy("Không tìm thấy tài liệu phù hợp.") : uiCopy("Chưa có tài liệu trong kênh.")}
            </Text>
          )}
          {files.map((attachment) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiCopy("Mở tệp {0}", attachment.name)}
              key={`group-info-file-${attachment.id}`}
              onPress={() => { setInfoVisible(false); onDownloadAttachment(attachment); }}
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
            {canManageGroups && !readOnly && !openedGroup.isDefault ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiCopy("Xóa kênh {0}", openedGroup.name)}
                onPress={() => confirmDeleteGroup(openedGroup)}
                style={styles.deleteConversationButton}
              >
                <Text style={styles.deleteConversationText}>{uiCopy("Xóa kênh")}</Text>
              </Pressable>
            ) : openedGroup.isDefault ? (
              <Text style={styles.muted}>{uiCopy("Chung là kênh mặc định của dự án.")}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardFrame>
  </DialogModal>

  );
}
