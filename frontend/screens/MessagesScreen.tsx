import { useLanguage, useUiCopy } from "../services/language.ts";
import { memo, useMemo } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import type { StoredMessage } from "../domain/chat.ts";
import { type ChatContact } from "../services/api.ts";
import { formatViDate, formatViDateTime, formatViTime, sameDay } from "../utils/calendar.ts";
import {
  directMessageStatusLabel,
  latestDirectMessagesByContact,
} from "../domain/directChatPolicy.ts";
import { styles } from "../styles/app.ts";
import CachedChatImage from "../components/chat/CachedChatImage.tsx";
import ChatCallLog from "../components/chat/ChatCallLog.tsx";
import { useVisibleChatRead } from "../hooks/chat/useVisibleChatRead.ts";
import Button from "../components/ui/Button.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import { CardGrid } from "../components/ui/Dashboard.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { colors } from "../styles/theme.ts";

type MessagesScreenProps = {
  currentUserId: string;
  contacts: ChatContact[];
  contactsLoading: boolean;
  contactsReady: boolean;
  search: string;
  searchResults: ChatContact[];
  searchStatus: "idle" | "loading" | "results" | "error";
  blockedUserIds: string[];
  selectedContact: ChatContact | null;
  messages: StoredMessage[];
  selectedMessages: StoredMessage[];
  unreadDirectIds: ReadonlySet<string>;
  canMarkRead: boolean;
  onMarkVisible: (messages: readonly StoredMessage[]) => void;
  opening: boolean;
  onSearchChange: (value: string) => void;
  onSearch: () => void;
  onRefreshContacts: () => void;
  onOpenContact: (contact: ChatContact) => void;
  onShowContactActions: (contact: ChatContact) => void;
  onRecallMessage: (messageId: string) => void;
  onDownloadAttachment: (
    attachment: NonNullable<StoredMessage["message"]["attachments"]>[number],
  ) => void;
};

function MessagesScreen({
  currentUserId,
  contacts,
  contactsLoading,
  contactsReady,
  search,
  searchResults,
  searchStatus,
  blockedUserIds,
  selectedContact,
  messages,
  selectedMessages,
  unreadDirectIds,
  canMarkRead,
  onMarkVisible,
  opening,
  onSearchChange,
  onSearch,
  onRefreshContacts,
  onOpenContact,
  onShowContactActions,
  onRecallMessage,
  onDownloadAttachment,
}: MessagesScreenProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  useVisibleChatRead(!!selectedContact && !opening && canMarkRead, selectedMessages, onMarkVisible);
  const query = search.trim();
  const searching = searchStatus === "loading";
  const submitSearch = () => {
    if (!searching && query.length >= 3) onSearch();
  };

  const latestByContact = useMemo(
    () => selectedContact ? null : latestDirectMessagesByContact(messages, currentUserId),
    [messages, currentUserId, selectedContact],
  );

  if (!selectedContact) {
    const conversations = [...contacts].sort((left, right) => {
      const leftTime = latestByContact?.get(left.id)?.message.timestamp ?? 0;
      const rightTime = latestByContact?.get(right.id)?.message.timestamp ?? 0;
      return rightTime - leftTime || left.name.localeCompare(right.name, "vi");
    });

    return (
      <>
        <View style={styles.chatSearchRow}>
          <View style={[styles.projectSearchBox, styles.chatSearchField]}>
            <Icon name="search" size={18} color={colors.primaryDark} />
            <TextInput
              accessibilityLabel={uiCopy("Tìm người dùng bằng email")}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder={uiCopy("Tìm bằng email")}
              placeholderTextColor={colors.textSoft}
              returnKeyType="search"
              style={styles.projectSearchInput}
              value={search}
              onChangeText={onSearchChange}
              onSubmitEditing={submitSearch}
            />
            {!!search && <IconButton icon="x" label={uiCopy("Xóa email tìm kiếm")} onPress={() => onSearchChange("")} />}
          </View>
          <Button label={searching ? uiCopy("Đang tìm…") : uiCopy("Tìm")} onPress={submitSearch} disabled={searching || query.length < 3} />
        </View>
        {query.length > 0 && query.length < 3 && (
          <Text style={styles.muted}>{uiCopy("Nhập ít nhất 3 ký tự trong email.")}</Text>
        )}
        {searchStatus === "error" && (
          <EmptyState icon="alert-circle" title={uiCopy("Chưa tìm được người dùng")} description={uiCopy("Kiểm tra kết nối rồi thử lại.")} action={{ label: uiCopy("Thử lại"), onPress: submitSearch }} />
        )}
        {searchStatus === "results" && !searchResults.length && (
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">{uiCopy("Không tìm thấy email phù hợp. Hãy thử một địa chỉ khác.")}</Text>
        )}
        {searchStatus === "results" && searchResults.length > 0 && (
          <View style={styles.searchResults}>
            <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Kết quả tìm kiếm")}</Text>
            {searchResults.map((contact) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiCopy("Bắt đầu chat với {0}", contact.name)}
                key={`search-${contact.id}`}
                onPress={() => onOpenContact(contact)}
                style={styles.searchResult}
              >
                <View style={styles.contactAvatar}>
                  <Text style={styles.contactAvatarText}>
                    {contact.name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.contactText}>
                  <Text style={styles.strong}>{contact.name}</Text>
                  <Text style={styles.muted}>{contact.email}</Text>
                </View>
                <Icon name="chevron-right" size={18} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.chatListHeading}>
          <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Cuộc trò chuyện")}</Text>
          <IconButton icon="refresh-cw" label={uiCopy("Làm mới cuộc trò chuyện")} onPress={onRefreshContacts} busy={contactsLoading} />
        </View>
        {!!conversations.length && <CardGrid columns={3} mobileColumns={1} minCardWidth={245}>{conversations.map((contact) => {
          const latest = latestByContact?.get(contact.id);
          const blocked = blockedUserIds.includes(contact.id);
          const unread = unreadDirectIds.has(contact.id);
          const preview = latest
            ? latest.message.type === "call"
              ? t("Cuộc gọi", "Call")
              : latest.message.type === "attachment"
                ? uiCopy("Tệp · {0}", latest.message.attachments?.[0]?.name || uiCopy("Tệp đính kèm"))
                : `${latest.message.senderId === currentUserId ? uiCopy("Bạn: ") : ""}${latest.message.recalledAt ? uiCopy("Tin nhắn đã thu hồi") : latest.message.body}`
            : blocked
              ? uiCopy("Đã chặn")
              : contact.email;
          return (
            <View key={contact.id} style={styles.conversationCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiCopy("Mở chat với {0}", contact.name) + (unread ? t(", có tin nhắn chưa xem", ", unread messages") : "")}
                style={({ pressed }) => [styles.conversationOpen, pressed && styles.pressed]}
                onPress={() => onOpenContact(contact)}
                onLongPress={() => onShowContactActions(contact)}
                delayLongPress={450}
              >
                <View style={styles.contactAvatar}>
                  <Text style={styles.contactAvatarText}>
                    {contact.name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.contactText}>
                  <View style={styles.contactTitleRow}>
                    <Text numberOfLines={1} style={[styles.strong, styles.contactText]}>{contact.name}</Text>
                    {unread && <View style={styles.chatUnreadDot} />}
                    {latest && <Text style={styles.muted}>
                      {sameDay(new Date(latest.message.timestamp), new Date())
                        ? formatViTime(latest.message.timestamp)
                        : formatViDate(latest.message.timestamp)}
                    </Text>}
                  </View>
                  <Text numberOfLines={1} style={styles.contactPreview}>
                    {blocked && latest ? uiCopy("Đã chặn · ") : ""}{preview}
                  </Text>
                </View>
              </Pressable>
              <IconButton icon="more-horizontal" label={uiCopy("Tùy chọn cuộc trò chuyện với ") + contact.name} onPress={() => onShowContactActions(contact)} />
            </View>
          );
        })}</CardGrid>}
        {contactsLoading && !conversations.length && (
          <ActivityIndicator color={colors.primary} accessibilityLabel={uiCopy("Đang tải cuộc trò chuyện")} />
        )}
        {!contactsLoading && !conversations.length && (
          <EmptyState
            icon={contactsReady ? "message-circle" : "alert-circle"}
            title={contactsReady ? uiCopy("Chưa có cuộc trò chuyện") : uiCopy("Chưa tải được cuộc trò chuyện")}
            description={contactsReady ? uiCopy("Tìm đồng đội bằng email để bắt đầu nhắn tin.") : uiCopy("Nhấn làm mới để thử lại.")}
          />
        )}
      </>
    );
  }

  const contactBlocked = blockedUserIds.includes(selectedContact.id);

  return (
    <>
      {contactBlocked && (
        <View style={styles.directStatusCard}>
          <Text style={styles.muted}>{uiCopy("Bạn đã chặn người dùng này. Tin nhắn mới sẽ bị từ chối.")}
          </Text>
        </View>
      )}
      {opening && !selectedMessages.length && (
        <Text style={styles.muted}>{uiCopy("Đang tải lịch sử trên thiết bị…")}</Text>
      )}
      {!opening && !selectedMessages.length && (
        <EmptyState icon="message-circle" title={uiCopy("Chưa có tin nhắn với ") + selectedContact.name} />
      )}
      {selectedMessages.map((row) => {
        const { message } = row;
        const outgoing = message.senderId === currentUserId;
        if (message.type === "call" && message.call)
          return <ChatCallLog key={message.messageId} call={message.call} timestamp={message.timestamp} outgoing={outgoing} />;
        const status = directMessageStatusLabel(row.status, outgoing);
        return (
          <View
            key={`${row.message.messageId}-${row.message.senderId}-${row.message.receiverId}`}
            style={[
              styles.messageRow,
              outgoing ? styles.messageRowOutgoing : styles.messageRowIncoming,
            ]}
          >
            <View
              style={[
                styles.messageBubble,
                outgoing ? styles.messageOutgoing : styles.messageIncoming,
                row.status === "failed" && styles.messageFailed,
              ]}
            >
              {outgoing && !row.message.recalledAt && !["pending", "failed"].includes(row.status) && (
                <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Thu hồi tin nhắn")}
                  hitSlop={8} style={{ alignSelf: "flex-end", padding: 3 }} onPress={() => onRecallMessage(row.message.messageId)}>
                  <Icon name="more-horizontal" size={19} />
                </Pressable>
              )}
              {!!row.message.recalledAt && <Text style={styles.muted}>{uiCopy("Tin nhắn đã thu hồi")}</Text>}
              {(row.message.attachments || []).map((attachment) =>
                attachment.mime.startsWith("image/") ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy("Mở ảnh {0}", attachment.name)}
                    key={attachment.id}
                    onPress={() => onDownloadAttachment(attachment)}
                  >
                    <CachedChatImage
                      attachment={attachment}
                      currentUserId={currentUserId}
                      resizeMode="cover"
                      style={styles.chatImage}
                    />
                    <Text numberOfLines={1} style={styles.attachmentName}>
                      {attachment.name}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={uiCopy("Tải tệp {0}", attachment.name)}
                    key={attachment.id}
                    onPress={() => onDownloadAttachment(attachment)}
                    style={styles.fileAttachment}
                  >
                    <Icon name="file-text" size={19} />
                    <View style={styles.contactText}>
                      <Text numberOfLines={2} style={styles.attachmentName}>
                        {attachment.name}
                      </Text>
                      <Text style={styles.messageMeta}>
                        {Math.ceil(attachment.size / 1024)} {uiCopy("KiB · Chạm để mở")}
                      </Text>
                    </View>
                  </Pressable>
                ),
              )}
              {!!row.message.body && (
                <Text style={styles.messageBody}>{row.message.body}</Text>
              )}
              <Text style={styles.messageMeta}>
                {formatViDateTime(row.message.timestamp)}
                {status ? ` · ${status}` : ""}
              </Text>
            </View>
          </View>
        );
      })}
    </>
  );
}

export default memo(MessagesScreen);
