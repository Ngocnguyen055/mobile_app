import React, { memo } from "react";
import { Pressable, Text, View } from "react-native";

import type { ChatContact } from "../../services/api.ts";
import { styles } from "../../styles/app.ts";
import IconButton from "../ui/IconButton.tsx";

type ChatToolbarProps = {
  contact: ChatContact;
  blocked: boolean;
  refreshing: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onOpenInfo: () => void;
};

function ChatToolbar({
  contact,
  blocked,
  refreshing,
  onBack,
  onRefresh,
  onOpenInfo,
}: ChatToolbarProps) {
  return (
    <View style={styles.contextToolbar}>
      <View style={styles.chatToolbarRow}>
        <IconButton icon="arrow-left" label="Quay lại danh sách cuộc trò chuyện" onPress={onBack} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Thông tin về ${contact.name}`}
          onPress={onOpenInfo}
          style={({ pressed }) => [styles.chatToolbarContact, pressed && styles.pressed]}
        >
          <View style={styles.chatToolbarAvatar}>
            <Text style={styles.contactAvatarText}>{contact.name.trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.contactText}>
            <Text style={styles.contextTitle} numberOfLines={1}>{contact.name}</Text>
            <Text style={styles.contextSubtitle} numberOfLines={1}>
              {contact.email}{blocked ? " · Đã chặn" : ""}
            </Text>
          </View>
        </Pressable>
        <IconButton icon="refresh-cw" label="Làm mới tin nhắn" onPress={onRefresh} busy={refreshing} />
        <IconButton icon="info" label="Thông tin cuộc trò chuyện" onPress={onOpenInfo} />
      </View>
    </View>
  );
}

export default memo(ChatToolbar);
