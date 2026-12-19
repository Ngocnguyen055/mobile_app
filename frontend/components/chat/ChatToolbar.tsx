import { useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import type { ChatContact } from "../../services/api.ts";
import { styles } from "../../styles/app.ts";
import IconButton from "../ui/IconButton.tsx";
import NotificationBell from "../ui/NotificationBell.tsx";
import ChatCallButton from "./ProjectCallButton.tsx";

type ChatToolbarProps = {
  contact: ChatContact;
  blocked: boolean;
  refreshing: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onOpenInfo: () => void;
  onOpenNotifications: () => void;
  hasUnreadNotifications: boolean;
};

function ChatToolbar({
  contact,
  blocked,
  refreshing,
  onBack,
  onRefresh,
  onOpenInfo,
  onOpenNotifications,
  hasUnreadNotifications,
}: ChatToolbarProps) {
  const uiCopy = useUiCopy();
  return (
    <View style={styles.contextToolbar}>
      <View style={styles.chatToolbarRow}>
        <IconButton icon="arrow-left" label={uiCopy("Quay lại danh sách cuộc trò chuyện")} onPress={onBack} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiCopy("Thông tin về {0}", contact.name)}
          onPress={onOpenInfo}
          style={({ pressed }) => [styles.chatToolbarContact, pressed && styles.pressed]}
        >
          <View style={styles.chatToolbarAvatar}>
            <Text style={styles.contactAvatarText}>{contact.name.trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.contactText}>
            <Text style={styles.contextTitle} numberOfLines={1}>{contact.name}</Text>
            <Text style={styles.contextSubtitle} numberOfLines={1}>
              {contact.email}{blocked ? uiCopy(" · Đã chặn") : ""}
            </Text>
          </View>
        </Pressable>
        <IconButton icon="refresh-cw" label={uiCopy("Làm mới tin nhắn")} onPress={onRefresh} busy={refreshing} />
        <NotificationBell unread={hasUnreadNotifications} onPress={onOpenNotifications} />
        {!blocked && <ChatCallButton target={{ kind: "direct", peerId: contact.id, name: contact.name }} />}
      </View>
    </View>
  );
}

export default memo(ChatToolbar);
