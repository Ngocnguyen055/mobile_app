import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, BackHandler, FlatList, Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ChatAttachment, ChatGroup, ChatMessage, StoredMessage } from "../../domain/chat.ts";
import { useChannelPins } from "../../hooks/chat/useChannelPins.ts";
import { styles } from "../../styles/app.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import { formatViDate, formatViDateTime } from "../../utils/calendar.ts";
import { groupDeliveryLabel, groupMessagesForDisplay, latestGroupMessage, messagePreview, userName } from "../../utils/groupMessages.ts";
import ChannelMessageAttachments from "../chat/ChannelMessageAttachments.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import GroupInfoModal from "../chat/GroupInfoModal.tsx";
import ProjectCallButton from "../chat/ProjectCallButton.tsx";
import { ProjectStamp } from "./ProjectCover.tsx";

type Props = {
  projectId: string;
  projectName: string;
  groups: ChatGroup[];
  group: ChatGroup | null;
  members: User[];
  currentUserId: string;
  messages: StoredMessage[];
  readOnly: boolean;
  canManageGroups: boolean;
  canModerate: boolean;
  conversationOpen: boolean;
  composer: ReactNode;
  onBack: () => void;
  onRefreshGroup: () => void;
  onSelectGroup: (group: ChatGroup) => void;
  onCreateGroup: (name: string) => Promise<void>;
  onCreateTaskFromMessage?: (message: ChatMessage, channelName: string) => void;
  onDeleteGroup: (group: ChatGroup) => void;
  onRecallMessage: (messageId: string) => void;
  onDownloadAttachment: (attachment: ChatAttachment) => void;
};

const searchText = (value: string) =>
  value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const messageKey = ({ messageId, senderId }: Pick<ChatMessage, "messageId" | "senderId">) =>
  `${messageId}:${senderId}`;
const avatarTones = [tones.leaf, tones.plum, tones.ochre, tones.clay];

function ProjectChatTab({
  projectId, projectName, groups, group, members, currentUserId, messages,
  readOnly, canManageGroups, canModerate, conversationOpen, composer,
  onBack, onRefreshGroup, onSelectGroup, onCreateGroup, onCreateTaskFromMessage, onDeleteGroup, onDownloadAttachment, onRecallMessage,
}: Props) {
  const [drawer, setDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [savingChannel, setSavingChannel] = useState(false);
  const [createError, setCreateError] = useState("");
  const [groupName, setGroupName] = useState("");
  const [filesVisible, setFilesVisible] = useState(false);
  const [panel, setPanel] = useState<"messages" | "pins">("messages");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [messageMenu, setMessageMenu] = useState<{ message: ChatMessage; canPin: boolean; canRecall: boolean } | null>(null);
  const channel = group?.projectId === projectId ? group : null;
  const canPin = !!channel && canModerate && !readOnly && !channel.archived;
  const pins = useChannelPins(channel);
  const orderedChannels = useMemo(() => groups.filter((item) => item.projectId === projectId)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name, "vi")), [groups, projectId]);
  const channelMessages = useMemo(
    () => groupMessagesForDisplay(messages, channel, currentUserId),
    [messages, channel, currentUserId],
  );
  const keyword = searching ? searchText(query) : "";
  const matching = keyword ? channelMessages.filter(([row]) => {
    const message = row.message;
    return searchText([
      message.body,
      userName(members, message.senderId),
      ...(message.attachments?.map((file) => file.name) ?? []),
    ].join(" ")).includes(keyword);
  }) : channelMessages;
  const timeline = matching.map((rows, index) => {
    const message = rows[0].message;
    const previous = matching[index - 1]?.[0].message;
    const day = formatViDate(message.timestamp);
    const newDay = !previous || formatViDate(previous.timestamp) !== day;
    const compact = !keyword && !newDay && previous?.senderId === message.senderId &&
      message.timestamp - previous.timestamp < 5 * 60_000;
    return { rows, day, showDay: !keyword && newDay, compact };
  }).reverse();
  const pinnedKeys = new Set(pins.rows.map(messageKey));

  useEffect(() => {
    if (channel && !conversationOpen) onSelectGroup(channel);
  }, [channel?.id, conversationOpen]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (panel === "pins") {
        setPanel("messages");
        return true;
      }
      if (searching) {
        Keyboard.dismiss();
        setSearching(false);
        setQuery("");
        return true;
      }
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [panel, searching, onBack]);

  const resetPanel = () => {
    setPanel("messages");
    setSearching(false);
    setQuery("");
    setFilesVisible(false);
  };
  const selectChannel = (selected: ChatGroup) => {
    setDrawer(false);
    if (selected.id === channel?.id) return;
    resetPanel();
    onSelectGroup(selected);
  };
  const createChannel = async () => {
    const name = groupName.trim();
    if (!name || savingChannel) return;
    setSavingChannel(true);
    setCreateError("");
    try {
      await onCreateGroup(name);
      setCreating(false);
      setGroupName("");
      resetPanel();
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "Chưa tạo được kênh.");
    } finally {
      setSavingChannel(false);
    }
  };
  const changePin = (message: Pick<ChatMessage, "messageId" | "senderId">, value: boolean) => {
    void pins.change(message, value).catch((cause) =>
      Alert.alert("Tin nhắn ghim", cause instanceof Error ? cause.message : "Chưa cập nhật được tin ghim."),
    );
  };
  const menuPinned = !!messageMenu && pinnedKeys.has(messageKey(messageMenu.message));
  const confirmDeleteChannel = (selected: ChatGroup) => {
    if (selected.isDefault) return;
    Alert.alert("Xóa kênh chat?", `Xóa kênh “${selected.name}” khỏi dự án.`, [
      { text: "Hủy", style: "cancel" },
      { text: "Xóa", style: "destructive", onPress: () => onDeleteGroup(selected) },
    ]);
  };

  return (
    <View style={groupStyles.workspace}>
      <View style={groupStyles.channelHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đổi kênh" onPress={() => setDrawer(true)} style={groupStyles.channelPicker}>
          <ProjectStamp icon="hash" tone="leaf" compact />
          <View style={styles.contactText}>
            <Text style={groupStyles.channelName} numberOfLines={1}>{channel?.name ?? "Kênh dự án"}</Text>
            <Text style={groupStyles.channelSubtitle}>
              {channel ? `${channel.members.length} thành viên` : "Chọn kênh"}{readOnly ? " · Chỉ xem" : ""}
            </Text>
          </View>
          <Icon name="chevron-down" size={18} />
        </Pressable>
        {!!channel && (
          <>
            {!readOnly && !channel.archived && channel.members.includes(currentUserId) && (
              <ProjectCallButton key={channel.id} channelId={channel.id} channelName={channel.name} composer={composer} />
            )}
            <Pressable
              accessibilityRole="button" accessibilityState={{ expanded: searching }} accessibilityLabel="Tìm tin nhắn trong kênh"
              onPress={() => {
                if (searching) Keyboard.dismiss();
                setPanel("messages");
                setSearching(!searching);
                setQuery("");
              }}
              style={groupStyles.headerButton}
            >
              <Icon name={searching ? "x" : "search"} color={colors.primaryDark} size={19} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Tệp đã chia sẻ trong kênh"
              onPress={() => setFilesVisible(true)} style={groupStyles.headerButton}>
              <Icon name="folder" color={colors.primaryDark} size={19} />
            </Pressable>
          </>
        )}
      </View>

      {!!channel && (
        <View accessibilityRole="tablist" style={groupStyles.workspaceTabs}>
          {(["messages", "pins"] as const).map((tab) => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: panel === tab }}
              accessibilityLabel={tab === "messages" ? "Tin nhắn trong kênh" : "Tin nhắn ghim"}
              onPress={() => {
                if (tab === "pins") Keyboard.dismiss();
                setPanel(tab);
              }}
              style={[groupStyles.workspaceTab, panel === tab && groupStyles.activeWorkspaceTab]}>
              <Icon name={tab === "messages" ? "message-square" : "bookmark"} size={15} color={panel === tab ? colors.primaryDark : colors.textSoft} />
              <Text style={[groupStyles.workspaceTabText, panel === tab && groupStyles.activeWorkspaceText]}>
                {tab === "messages" ? "Tin nhắn" : pins.rows.length ? `Ghim · ${pins.rows.length}` : "Ghim"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {panel === "messages" && searching && (
        <View style={groupStyles.searchPanel}>
          <TextInput accessibilityLabel="Nhập từ khóa tìm tin nhắn" placeholder="Nội dung, người gửi hoặc tên tệp"
            placeholderTextColor={colors.textSoft} value={query} onChangeText={setQuery}
            autoFocus returnKeyType="search" style={styles.input} />
          {!!keyword && <Text style={styles.muted}>{matching.length} kết quả trong kênh</Text>}
        </View>
      )}

      {panel === "messages" ? (
        <FlatList
          key={`${channel?.id ?? ""}:${!!keyword}`}
          style={groupStyles.timeline}
          contentContainerStyle={[groupStyles.timelineContent, !timeline.length && groupStyles.emptyTimeline]}
          data={timeline}
          inverted={!keyword && timeline.length > 0}
          maintainVisibleContentPosition={keyword ? undefined : { minIndexForVisible: 0, autoscrollToTopThreshold: 50 }}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => messageKey(item.rows[0].message)}
          ListEmptyComponent={
            <View style={groupStyles.emptyConversation}>
              {!keyword && channel && (
                <ProjectStamp icon="message-square" tone="leaf" />
              )}
              <Text style={groupStyles.emptyConversationTitle}>
                {keyword ? "Không có tin nhắn phù hợp" : channel ? "Chưa có tin nhắn" : "Đang tải kênh"}
              </Text>
              {!keyword && channel && !readOnly && (
                <Text style={groupStyles.emptyConversationHint}>
                  Gửi tin nhắn hoặc đính kèm tài liệu để bắt đầu ở #{channel.name}.
                </Text>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const { message } = item.rows[0];
            const outgoing = message.senderId === currentUserId;
            const name = outgoing ? "Bạn" : userName(members, message.senderId);
            const avatarTone = avatarTones[message.senderId.charCodeAt(message.senderId.length - 1) % avatarTones.length] ?? tones.leaf;
            const delivery = groupDeliveryLabel(item.rows, outgoing);
            const pinned = pinnedKeys.has(messageKey(message));
            const sent = item.rows.some(({ status }) => status !== "pending" && status !== "failed");
            const canShowPin = canPin && sent;
            const canRecall = outgoing && sent && !readOnly && !channel?.archived;
            const canShowActions = !message.recalledAt && (canShowPin || canRecall || !!onCreateTaskFromMessage);
            const openMenu = () => setMessageMenu({ message, canPin: canShowPin, canRecall });
            return (
              <View>
                {item.showDay && <Text style={groupStyles.dayDividerText}>{item.day}</Text>}
                <View style={[groupStyles.channelMessage, outgoing && groupStyles.channelMessageOutgoing, item.compact && groupStyles.compactMessage]}>
                  {!outgoing && <View style={[groupStyles.senderAvatar, { backgroundColor: avatarTone.paper }, item.compact && groupStyles.hiddenAvatar]}>
                    {!item.compact && <Text style={[groupStyles.senderName, { color: avatarTone.ink }]}>{name.charAt(0).toUpperCase() || "?"}</Text>}
                  </View>}
                  <Pressable onLongPress={canShowActions && !pins.saving ? openMenu : undefined}
                    style={[groupStyles.messageContent, outgoing && groupStyles.messageContentOutgoing, item.rows.every(({ status }) => status === "failed") && styles.messageFailed]}>
                    {(!item.compact || pinned) && (
                      <View style={groupStyles.messageHeader}>
                        {!item.compact && <Text style={groupStyles.senderName}>{name}</Text>}
                        {!item.compact && <Text style={styles.messageMeta}>{formatViDateTime(message.timestamp).slice(-5)}</Text>}
                        {pinned && <Text style={groupStyles.pinBadge}>Ghim</Text>}
                      </View>
                    )}
                    {!!message.recalledAt && <Text style={styles.muted}>Tin nhắn đã thu hồi</Text>}
                    {!!message.body && <Text selectable style={styles.messageBody}>{message.body}</Text>}
                    <ChannelMessageAttachments attachments={message.attachments} currentUserId={currentUserId} onDownload={onDownloadAttachment} />
                    {!!delivery && <Text style={styles.messageMeta}>{delivery}</Text>}
                  </Pressable>
                  {canShowActions && (
                    <Pressable accessibilityRole="button" accessibilityLabel={pinned ? "Tùy chọn tin đã ghim" : "Tùy chọn tin nhắn"}
                      disabled={pins.saving} onPress={openMenu} style={groupStyles.messageMenu}>
                      <Icon name="more-horizontal" size={18} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />
      ) : (
        <FlatList style={groupStyles.timeline} contentContainerStyle={groupStyles.timelineContent} data={pins.rows} keyExtractor={messageKey}
          ListHeaderComponent={pins.error ? (
            <Pressable accessibilityRole="button" onPress={() => void pins.reload(true)} style={groupStyles.emptyPanel}>
              <Text style={styles.error}>{pins.error}</Text>
              <Text style={groupStyles.activeWorkspaceText}>Thử lại</Text>
            </Pressable>
          ) : null}
          ListEmptyComponent={pins.error ? null : (
            <View style={groupStyles.emptyPanel}>
              <Text style={styles.strong}>{pins.loading ? "Đang tải tin ghim…" : "Chưa có tin ghim"}</Text>
              {!pins.loading && canPin && <Text style={styles.muted}>Mở tùy chọn của một tin nhắn để ghim cho cả kênh.</Text>}
            </View>
          )}
          renderItem={({ item }) => (
            <View style={groupStyles.pinCard}>
              <Text style={groupStyles.senderName}>{userName(members, item.senderId)}</Text>
              <Text style={styles.messageMeta}>
                {formatViDateTime(item.timestamp)} · Ghim bởi {item.pinnedBy === currentUserId ? "bạn" : userName(members, item.pinnedBy)}
              </Text>
              {!!item.body && <Text selectable style={styles.messageBody}>{item.body}</Text>}
              <ChannelMessageAttachments attachments={item.attachments} currentUserId={currentUserId} onDownload={onDownloadAttachment} />
              {canPin && (
                <Pressable accessibilityRole="button" disabled={pins.saving} onPress={() => changePin(item, false)} style={groupStyles.pinRemove}>
                  <Text style={groupStyles.activeWorkspaceText}>Bỏ ghim</Text>
                </Pressable>
              )}
            </View>
          )}
        />
      )}
      {panel === "messages" && !searching && conversationOpen && composer}

      {channel && (
        <GroupInfoModal key={channel.id} openedGroup={channel} messages={messages} currentUserId={currentUserId}
          infoVisible={filesVisible} canManageGroups={canManageGroups} readOnly={readOnly} setInfoVisible={setFilesVisible}
          confirmDeleteGroup={confirmDeleteChannel} onDownloadAttachment={onDownloadAttachment} />
      )}

      <Modal transparent visible={drawer} animationType="fade" onRequestClose={() => setDrawer(false)}>
        <View style={groupStyles.drawerOverlay}>
          <SafeAreaView edges={["bottom"]} style={groupStyles.channelDrawer}>
            <View style={groupStyles.listHeader}>
              <View style={styles.contactText}>
                <Text numberOfLines={2} style={groupStyles.drawerProject}>{projectName}</Text>
                <Text style={groupStyles.drawerLabel}>Kênh dự án</Text>
              </View>
              <IconButton icon="x" label="Đóng danh sách kênh" onPress={() => setDrawer(false)} dark />
            </View>
            <ScrollView style={groupStyles.drawerScroll} keyboardShouldPersistTaps="handled">
              {orderedChannels.map((item) => {
                const selected = item.id === channel?.id;
                return (
                  <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }}
                    accessibilityLabel={`Mở kênh ${item.name}`} onPress={() => selectChannel(item)}
                    style={[groupStyles.drawerChannel, selected && groupStyles.selectedChannel]}>
                    <Icon name="hash" size={17} color={colors.highlight} />
                    <View style={styles.contactText}>
                      <Text numberOfLines={1} style={groupStyles.drawerChannelName}>{item.name}</Text>
                      <Text numberOfLines={1} style={groupStyles.drawerLabel}>
                        {messagePreview(latestGroupMessage(messages, item.id), members, currentUserId)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={groupStyles.drawerActions}>
              <Pressable accessibilityRole="button" onPress={onRefreshGroup} style={groupStyles.headerButton}>
                <Text style={groupStyles.headerLabel}>Làm mới</Text>
              </Pressable>
              {canManageGroups && !readOnly && (
                <Pressable accessibilityRole="button" onPress={() => { setDrawer(false); setCreateError(""); setCreating(true); }} style={groupStyles.createButton}>
                  <Text style={groupStyles.createText}>Tạo kênh</Text>
                </Pressable>
              )}
            </View>
          </SafeAreaView>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại cuộc trò chuyện" style={groupStyles.drawerBackdrop} onPress={() => setDrawer(false)} />
        </View>
      </Modal>

      <Modal transparent visible={creating} animationType="fade" onRequestClose={() => setCreating(false)}>
        <View style={groupStyles.modalOverlay}>
          <View style={groupStyles.creatorModal}>
            <Text style={groupStyles.creatorTitle}>Tạo kênh chat</Text>
            <Text style={styles.muted}>Thành viên dự án có thể xem và trò chuyện trong kênh.</Text>
            <TextInput accessibilityLabel="Tên kênh chat" placeholder="Tên kênh" placeholderTextColor={colors.textSoft}
              editable={!savingChannel} maxLength={80} value={groupName} onChangeText={setGroupName}
              onSubmitEditing={() => void createChannel()} style={groupStyles.creatorInput} />
            {!!createError && <Text style={styles.error}>{createError}</Text>}
            <View style={groupStyles.creatorActions}>
              <Pressable accessibilityRole="button" disabled={savingChannel} onPress={() => setCreating(false)} style={groupStyles.cancelButton}>
                <Text style={groupStyles.cancelText}>Hủy</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={!groupName.trim() || savingChannel} onPress={() => void createChannel()}
                style={[groupStyles.createButton, (!groupName.trim() || savingChannel) && styles.disabled]}>
                <Text style={groupStyles.createText}>{savingChannel ? "Đang tạo…" : "Tạo kênh"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal transparent visible={!!messageMenu} animationType="fade" onRequestClose={() => setMessageMenu(null)}>
        <View style={groupStyles.modalOverlay}>
          <Pressable style={styles.modalDismissArea} onPress={() => setMessageMenu(null)} accessibilityLabel="Đóng tùy chọn tin nhắn" />
          <View style={groupStyles.creatorModal} accessibilityViewIsModal>
            <Text style={groupStyles.creatorTitle}>Tùy chọn tin nhắn</Text>
            {messageMenu && channel && onCreateTaskFromMessage && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => { setMessageMenu(null); onCreateTaskFromMessage(messageMenu.message, channel.name); }}>
              <Icon name="check-square" size={18} /><Text style={styles.strong}>Tạo công việc</Text>
            </Pressable>}
            {messageMenu?.canPin && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => { setMessageMenu(null); changePin(messageMenu.message, !menuPinned); }}>
              <Icon name="bookmark" size={18} /><Text style={styles.strong}>{menuPinned ? "Bỏ ghim" : "Ghim cho cả kênh"}</Text>
            </Pressable>}
            {messageMenu?.canRecall && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => { setMessageMenu(null); setTimeout(() => onRecallMessage(messageMenu.message.messageId), 200); }}>
              <Icon name="corner-up-left" size={18} color={colors.dangerDark} /><Text style={[styles.strong, { color: colors.dangerDark }]}>Thu hồi tin nhắn</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" onPress={() => setMessageMenu(null)} style={groupStyles.menuAction}>
              <Icon name="x" size={18} /><Text style={styles.strong}>Đóng</Text>
            </Pressable>
          </View>
          <Pressable style={styles.modalDismissArea} onPress={() => setMessageMenu(null)} accessibilityElementsHidden importantForAccessibility="no" />
        </View>
      </Modal>
    </View>
  );
}

export default memo(ProjectChatTab);
