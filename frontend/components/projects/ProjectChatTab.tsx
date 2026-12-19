import FormScrollView from "../ui/FormScrollView.tsx";
import KeyboardFrame from "../ui/KeyboardFrame.tsx";
import { memo, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BackHandler, FlatList, Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { projectChannelLabel, type ChatAttachment, type ChatGroup, type ChatMessage, type StoredMessage } from "../../domain/chat.ts";
import { useVisibleChatRead } from "../../hooks/chat/useVisibleChatRead.ts";
import { useChannelPins } from "../../hooks/chat/useChannelPins.ts";
import { useLanguage, useUiCopy } from "../../services/language.ts";
import { WorkspaceMenuContext, WorkspaceThreadContext } from "../ui/ProjectToolbar.tsx";
import { styles } from "../../styles/app.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import { formatViDate, formatViDateTime, formatWeekdayDate } from "../../utils/calendar.ts";
import { groupDeliveryLabel, groupMessagesForDisplay, latestGroupMessage, messagePreview, userName } from "../../utils/groupMessages.ts";
import ChannelMessageAttachments from "../chat/ChannelMessageAttachments.tsx";
import ChatCallLog from "../chat/ChatCallLog.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import GroupInfoModal from "../chat/GroupInfoModal.tsx";
import ChatCallButton from "../chat/ProjectCallButton.tsx";
import { ProjectStamp } from "./ProjectCover.tsx";
import { errorMessage } from "../../utils/errors.ts";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";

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
  canMarkRead: boolean;
  unreadChannelIds: ReadonlySet<string>;
  onMarkVisible: (messages: readonly StoredMessage[]) => void;
  composer: ReactNode;
  onBack: () => void;
  onRefreshGroup: () => void;
  onSelectGroup: (group: ChatGroup) => void;
  onCreateGroup: (name: string) => Promise<void>;
  onCreateTaskFromMessage?: (message: ChatMessage, channelName: string) => void;
  onDeleteGroup: (group: ChatGroup) => void;
  onRecallMessage: (messageId: string, onConfirmed?: () => void) => void;
  onDownloadAttachment: (attachment: ChatAttachment) => void;
};

const searchText = (value: string) =>
  value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const messageKey = ({ messageId, senderId }: Pick<ChatMessage, "messageId" | "senderId">) =>
  `${messageId}:${senderId}`;
const avatarTones = [tones.leaf, tones.plum, tones.ochre, tones.clay];

function ProjectChatTab({
  projectId, projectName, groups, group, members, currentUserId, messages,
  readOnly, canManageGroups, canModerate, conversationOpen, canMarkRead, unreadChannelIds, onMarkVisible, composer,
  onBack, onRefreshGroup, onSelectGroup, onCreateGroup, onCreateTaskFromMessage, onDeleteGroup, onDownloadAttachment, onRecallMessage,
}: Props) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { language, t } = useLanguage();
  const openThread = useContext(WorkspaceThreadContext);
  const openWorkspaceMenu = useContext(WorkspaceMenuContext);
  const [drawer, setDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [savingChannel, setSavingChannel] = useState(false);
  const [createError, setCreateError] = useState("");
  const [groupName, setGroupName] = useState("");
  const [filesVisible, setFilesVisible] = useState(false);
  const [panel, setPanel] = useState<"messages" | "pins">("messages");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [atLatest, setAtLatest] = useState(true);
  const [messageMenu, setMessageMenu] = useState<{ message: ChatMessage; canPin: boolean; canRecall: boolean; canThread: boolean; authorName: string } | null>(null);
  const channel = group?.projectId === projectId ? group : null;
  const channelLabel = channel ? projectChannelLabel(channel, language) : uiCopy("Kênh dự án");
  const joined = !!channel && channel.members.includes(currentUserId);
  const canPin = joined && canModerate && !readOnly && !channel.archived;
  const pins = useChannelPins(joined ? channel : null);
  const orderedChannels = useMemo(() => groups.filter((item) => item.projectId === projectId)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name, "vi")), [groups, projectId]);
  const channelMessages = useMemo(
    () => joined ? groupMessagesForDisplay(messages, channel, currentUserId) : [],
    [messages, channel, currentUserId, joined],
  );
  const visibleRows = useMemo(() => channelMessages.flat(), [channelMessages]);
  useVisibleChatRead(canMarkRead && joined && conversationOpen && atLatest && panel === "messages" &&
    !drawer && !searching && !creating && !filesVisible && !messageMenu, visibleRows, onMarkVisible);
  const keyword = searching ? searchText(query) : "";
  const matching = keyword ? channelMessages.filter(([row]) => {
    const message = row.message;
    return searchText([
      message.body,
      message.call?.callerName,
      userName(members, message.senderId),
      ...(message.attachments?.map((file) => file.name) ?? []),
    ].join(" ")).includes(keyword);
  }) : channelMessages;
  const timeline = matching.map((rows, index) => {
    const message = rows[0].message;
    const previous = matching[index - 1]?.[0].message;
    const day = formatViDate(message.timestamp);
    const newDay = !previous || formatViDate(previous.timestamp) !== day;
    const compact = !keyword && !newDay && message.type !== "call" && previous?.type !== "call" && previous?.senderId === message.senderId &&
      message.timestamp - previous.timestamp < 5 * 60_000;
    return { rows, showDay: !keyword && newDay, compact };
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
    setAtLatest(true);
    setPanel("messages");
    setSearching(false);
    setQuery("");
    setFilesVisible(false);
  };
  useEffect(() => {
    resetPanel();
    setMessageMenu(null);
  }, [channel?.id]);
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
      setCreateError(errorMessage(cause, uiCopy("Chưa tạo được kênh.")));
    } finally {
      setSavingChannel(false);
    }
  };
  const changePin = (message: Pick<ChatMessage, "messageId" | "senderId">, value: boolean, onChanged?: () => void) => {
    void pins.change(message, value).then(onChanged).catch((cause) =>
      showDialog(uiCopy("Tin nhắn ghim"), errorMessage(cause, uiCopy("Chưa cập nhật được tin ghim."))),
    );
  };
  const menuPinned = !!messageMenu && pinnedKeys.has(messageKey(messageMenu.message));
  const openChannelOptions = () => showDialog(channel ? `# ${channelLabel}` : uiCopy("Kênh dự án"), projectName, [
    ...(joined ? [
      { text: pins.rows.length ? uiCopy("Tin nhắn ghim · {0}", pins.rows.length) : uiCopy("Tin nhắn ghim"), onPress: () => { resetPanel(); setPanel("pins"); } },
      { text: uiCopy("Tệp đã chia sẻ trong kênh"), onPress: () => setFilesVisible(true) },
    ] : []),
    { text: uiCopy("Đổi kênh"), onPress: () => setDrawer(true) },
    { text: uiCopy("Quay về màn trước"), onPress: onBack },
    { text: uiCopy("Đóng"), style: "cancel" },
  ]);
  const confirmDeleteChannel = (selected: ChatGroup) => {
    if (selected.isDefault) return;
    showDialog(uiCopy("Xóa kênh chat?"), uiCopy("Xóa kênh “{0}” khỏi dự án.", selected.name), [
      { text: uiCopy("Hủy"), style: "cancel" },
      { text: uiCopy("Xóa"), style: "destructive", onPress: () => {
        setFilesVisible(false);
        onDeleteGroup(selected);
      } },
    ]);
  };

  return (
    <View style={groupStyles.workspace}>
      <View style={groupStyles.channelHeader}>
        {openWorkspaceMenu && <IconButton icon="menu" label={t("Mở menu dự án và kênh", "Open project and channel menu")} onPress={openWorkspaceMenu} />}
        <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Tùy chọn kênh {0}", channelLabel)} onPress={openChannelOptions} style={groupStyles.channelPicker}>
          <View style={styles.contactText}>
            <Text accessibilityRole="header" style={groupStyles.channelName} numberOfLines={1}>{channel ? `# ${channelLabel}` : channelLabel}</Text>
            <Text style={groupStyles.channelSubtitle}>
              {projectName}{readOnly ? uiCopy(" · Chỉ xem") : ""}
            </Text>
          </View>
        </Pressable>
        {joined && (
          <>
            {!readOnly && !channel.archived && channel.members.includes(currentUserId) && (
              <ChatCallButton key={channel.id} target={{ kind: "group", channelId: channel.id, name: channelLabel }} />
            )}
            <Pressable
              accessibilityRole="button" accessibilityState={{ expanded: searching }} accessibilityLabel={uiCopy("Tìm tin nhắn trong kênh")}
              onPress={() => {
                if (searching) Keyboard.dismiss();
                setPanel("messages");
                setSearching(!searching);
                setQuery("");
              }}
              style={groupStyles.headerButton}
            >
              <Icon name={searching ? "x" : "search"} color={colors.text} size={22} />
            </Pressable>
          </>
        )}
      </View>

      {panel === "pins" && <View style={groupStyles.channelHeader}>
        <IconButton icon="arrow-left" label={uiCopy("Tin nhắn trong kênh")} onPress={() => setPanel("messages")} />
        <Text accessibilityRole="header" style={groupStyles.channelName}>{uiCopy("Tin nhắn ghim")}</Text>
      </View>}

      {panel === "messages" && !searching && !!pins.rows.length && (
        <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Xem tin nhắn ghim")}
          style={groupStyles.pinnedBanner} onPress={() => setPanel("pins")}>
          <Icon name="bookmark" size={17} color={colors.primaryDark} />
          <Text style={[styles.strong, styles.contactText]} numberOfLines={1}>
            {pins.rows[0].body || pins.rows[0].attachments?.[0]?.name || uiCopy("Tin đã ghim")}
          </Text>
          <Text style={groupStyles.activeWorkspaceText}>{pins.rows.length} tin ghim</Text>
        </Pressable>
      )}

      {panel === "messages" && searching && (
        <View style={groupStyles.searchPanel}>
          <TextInput accessibilityLabel={uiCopy("Nhập từ khóa tìm tin nhắn")} placeholder={uiCopy("Nội dung, người gửi hoặc tên tệp")}
            placeholderTextColor={colors.textSoft} value={query} onChangeText={setQuery}
            autoFocus returnKeyType="search" style={styles.input} />
          {!!keyword && <Text style={styles.muted}>{matching.length} {uiCopy("kết quả trong kênh")}</Text>}
        </View>
      )}

      {panel === "messages" ? (
        <FlatList
          key={`${channel?.id ?? ""}:${!!keyword}`}
          style={groupStyles.timeline}
          contentContainerStyle={[groupStyles.timelineContent, !timeline.length ? groupStyles.emptyTimeline : !keyword && groupStyles.invertedTimeline]}
          data={timeline}
          inverted={!keyword && timeline.length > 0}
          onScroll={(event) => setAtLatest(event.nativeEvent.contentOffset.y <= 64)}
          scrollEventThrottle={32}
          maintainVisibleContentPosition={keyword ? undefined : { minIndexForVisible: 0, autoscrollToTopThreshold: 50 }}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => messageKey(item.rows[0].message)}
          ListEmptyComponent={
            <View style={groupStyles.emptyConversation}>
              {!keyword && channel && (
                <ProjectStamp icon="message-square" tone="leaf" />
              )}
              <Text style={groupStyles.emptyConversationTitle}>
                {keyword ? uiCopy("Không có tin nhắn phù hợp") : channel ? joined ? uiCopy("Chưa có tin nhắn") : uiCopy("Bạn chưa tham gia kênh này") : uiCopy("Đang tải kênh")}
              </Text>
              {!keyword && channel && joined && !readOnly && (
                <Text style={groupStyles.emptyConversationHint}>{uiCopy("Gửi tin nhắn hoặc đính kèm tài liệu để bắt đầu ở #")}{channelLabel}.
                </Text>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const { message } = item.rows[0];
            const outgoing = message.senderId === currentUserId;
            const name = outgoing ? t("Bạn", "You") : userName(members, message.senderId);
            const avatarTone = avatarTones[message.senderId.charCodeAt(message.senderId.length - 1) % avatarTones.length] ?? tones.leaf;
            const delivery = groupDeliveryLabel(item.rows, outgoing);
            const pinned = pinnedKeys.has(messageKey(message));
            const sent = item.rows.some(({ status }) => status !== "pending" && status !== "failed");
            const canThread = sent && !message.recalledAt && !!channel;
            const canShowPin = canPin && sent;
            const canRecall = outgoing && sent && !readOnly && !channel?.archived;
            const canShowActions = !message.recalledAt && (canThread || canShowPin || canRecall || !!onCreateTaskFromMessage);
            const openMenu = () => setMessageMenu({ message, canPin: canShowPin, canRecall, canThread, authorName: name });
            return (
              <View>
                {item.showDay && <View style={groupStyles.dayDivider}>
                  <View style={groupStyles.dayLine} /><Text style={groupStyles.dayDividerText}>{formatWeekdayDate(message.timestamp, language)}</Text><View style={groupStyles.dayLine} />
                </View>}
                {message.type === "call" && message.call ? (
                  <ChatCallLog call={message.call} timestamp={message.timestamp} outgoing={outgoing} />
                ) : (
                  <View style={[groupStyles.channelMessage, outgoing && groupStyles.outgoingMessage, item.compact && groupStyles.compactMessage]}>
                    {!outgoing && <View style={[groupStyles.senderAvatar, { backgroundColor: avatarTone.paper }, item.compact && groupStyles.hiddenAvatar]}>
                      {!item.compact && <Text style={[groupStyles.senderName, { color: avatarTone.ink }]}>{name.charAt(0).toUpperCase() || "?"}</Text>}
                    </View>}
                    <Pressable onLongPress={canShowActions && !pins.saving ? openMenu : undefined}
                      style={[groupStyles.messageContent, outgoing && [styles.messageBubble, styles.messageOutgoing, groupStyles.outgoingContent],
                        item.rows.every(({ status }) => status === "failed") && styles.messageFailed]}>
                      {(!item.compact || pinned) && (
                        <View style={[groupStyles.messageHeader, outgoing && groupStyles.outgoingHeader]}>
                          {!item.compact && <Text style={groupStyles.senderName}>{name}</Text>}
                          {!item.compact && <Text style={styles.messageMeta}>{formatViDateTime(message.timestamp).slice(-5)}</Text>}
                          {pinned && <Text style={groupStyles.pinBadge}>{t("Đã ghim", "Pinned")}</Text>}
                        </View>
                      )}
                      {!!message.recalledAt && <Text style={styles.muted}>{uiCopy("Tin nhắn đã thu hồi")}</Text>}
                      {!!message.body && <Text selectable style={styles.messageBody}>{message.body}</Text>}
                      <ChannelMessageAttachments attachments={message.attachments} currentUserId={currentUserId} onDownload={onDownloadAttachment} />
                      {!!delivery && <Text style={[styles.messageMeta, outgoing && groupStyles.outgoingMeta]}>{delivery}</Text>}
                    </Pressable>
                    {canShowActions && (
                      <Pressable accessibilityRole="button" accessibilityLabel={pinned ? uiCopy("Tùy chọn tin đã ghim") : uiCopy("Tùy chọn tin nhắn")}
                        disabled={pins.saving} onPress={openMenu} style={groupStyles.messageMenu}>
                        <Icon name="more-horizontal" size={18} />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />
      ) : (
        <FlatList style={groupStyles.timeline} contentContainerStyle={groupStyles.timelineContent} data={pins.rows} keyExtractor={messageKey}
          ListHeaderComponent={pins.error ? (
            <Pressable accessibilityRole="button" onPress={() => void pins.reload(true)} style={groupStyles.emptyPanel}>
              <Text style={styles.error}>{pins.error}</Text>
              <Text style={groupStyles.activeWorkspaceText}>{uiCopy("Thử lại")}</Text>
            </Pressable>
          ) : null}
          ListEmptyComponent={pins.error ? null : (
            <View style={groupStyles.emptyPanel}>
              <Text style={styles.strong}>{pins.loading ? uiCopy("Đang tải tin ghim…") : uiCopy("Chưa có tin ghim")}</Text>
              {!pins.loading && canPin && <Text style={styles.muted}>{uiCopy("Mở tùy chọn của một tin nhắn để ghim cho cả kênh.")}</Text>}
            </View>
          )}
          renderItem={({ item }) => (
            <View style={groupStyles.pinCard}>
              <Text style={groupStyles.senderName}>{userName(members, item.senderId)}</Text>
              <Text style={styles.messageMeta}>
                {formatViDateTime(item.timestamp)} {uiCopy("· Ghim bởi") + " "}{item.pinnedBy === currentUserId ? uiCopy("bạn") : userName(members, item.pinnedBy)}
              </Text>
              {!!item.body && <Text selectable style={styles.messageBody}>{item.body}</Text>}
              <ChannelMessageAttachments attachments={item.attachments} currentUserId={currentUserId} onDownload={onDownloadAttachment} />
              {canPin && (
                <Pressable accessibilityRole="button" disabled={pins.saving} onPress={() => changePin(item, false)} style={groupStyles.pinRemove}>
                  <Text style={groupStyles.activeWorkspaceText}>{uiCopy("Bỏ ghim")}</Text>
                </Pressable>
              )}
            </View>
          )}
        />
      )}
      {joined && panel === "messages" && !searching && conversationOpen && composer}
      {joined && channel && (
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
                <Text style={groupStyles.drawerLabel}>{uiCopy("Kênh dự án")}</Text>
              </View>
              <IconButton icon="x" label={uiCopy("Đóng danh sách kênh")} onPress={() => setDrawer(false)} dark />
            </View>
            <ScrollView style={groupStyles.drawerScroll} keyboardShouldPersistTaps="handled">
              {orderedChannels.map((item) => {
                const selected = item.id === channel?.id;
                const unread = unreadChannelIds.has(item.id);
                return (
                  <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }}
                    accessibilityLabel={uiCopy("Mở kênh {0}", projectChannelLabel(item, language)) +
                      (unread ? t(", có tin nhắn chưa xem", ", unread messages") : "")} onPress={() => selectChannel(item)}
                    style={[groupStyles.drawerChannel, selected && groupStyles.selectedChannel]}>
                    <Icon name="hash" size={17} color={colors.highlight} />
                    <View style={styles.contactText}>
                      <Text numberOfLines={1} style={groupStyles.drawerChannelName}>{projectChannelLabel(item, language)}</Text>
                      <Text numberOfLines={1} style={groupStyles.drawerLabel}>
                        {messagePreview(latestGroupMessage(messages, item.id), members, currentUserId)}
                      </Text>
                    </View>
                    {unread && <View style={styles.chatUnreadDot} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={groupStyles.drawerActions}>
              <Pressable accessibilityRole="button" onPress={onRefreshGroup} style={groupStyles.headerButton}>
                <Text style={groupStyles.headerLabel}>{uiCopy("Làm mới")}</Text>
              </Pressable>
              {canManageGroups && !readOnly && (
                <Pressable accessibilityRole="button" onPress={() => { setDrawer(false); setCreateError(""); setCreating(true); }} style={groupStyles.createButton}>
                  <Text style={groupStyles.createText}>{uiCopy("Tạo kênh")}</Text>
                </Pressable>
              )}
            </View>
          </SafeAreaView>
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Quay lại cuộc trò chuyện")} style={groupStyles.drawerBackdrop} onPress={() => setDrawer(false)} />
        </View>
      </Modal>

      <Modal transparent visible={creating} animationType="fade" onRequestClose={() => setCreating(false)}>
        <KeyboardFrame style={groupStyles.modalOverlay}>
          <View style={groupStyles.creatorModal}>
            <FormScrollView style={groupStyles.creatorScroll} contentContainerStyle={groupStyles.creatorContent}>
              <Text style={groupStyles.creatorTitle}>{uiCopy("Tạo kênh chat")}</Text>
            <Text style={styles.muted}>{uiCopy("Thành viên dự án có thể xem và trò chuyện trong kênh.")}</Text>
            <TextInput accessibilityLabel={uiCopy("Tên kênh chat")} placeholder={uiCopy("Tên kênh")} placeholderTextColor={colors.textSoft}
              editable={!savingChannel} maxLength={80} value={groupName} onChangeText={setGroupName}
              onSubmitEditing={() => void createChannel()} style={groupStyles.creatorInput} />
            {!!createError && <Text style={styles.error}>{createError}</Text>}
            <View style={groupStyles.creatorActions}>
              <Pressable accessibilityRole="button" disabled={savingChannel} onPress={() => setCreating(false)} style={groupStyles.cancelButton}>
                <Text style={groupStyles.cancelText}>{uiCopy("Hủy")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={!groupName.trim() || savingChannel} onPress={() => void createChannel()}
                style={[groupStyles.createButton, (!groupName.trim() || savingChannel) && styles.disabled]}>
                <Text style={groupStyles.createText}>{savingChannel ? uiCopy("Đang tạo…") : uiCopy("Tạo kênh")}</Text>
              </Pressable>
            </View>
            </FormScrollView>
          </View>
        </KeyboardFrame>
      </Modal>
      <DialogModal transparent visible={!!messageMenu} animationType="fade" onRequestClose={() => setMessageMenu(null)}>
        <View style={groupStyles.modalOverlay}>
          <Pressable style={styles.modalDismissArea} onPress={() => setMessageMenu(null)} accessibilityLabel={uiCopy("Đóng tùy chọn tin nhắn")} />
          <View style={groupStyles.creatorModal} accessibilityViewIsModal>
            <Text style={groupStyles.creatorTitle}>{uiCopy("Tùy chọn tin nhắn")}</Text>
            {messageMenu?.canThread && channel && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => { setMessageMenu(null); openThread({ group: channel, message: messageMenu.message, authorName: messageMenu.authorName }); }}>
              <Icon name="corner-down-right" size={18} /><Text style={styles.strong}>{t("Phản hồi", "Reply")}</Text>
            </Pressable>}
            {messageMenu && channel && onCreateTaskFromMessage && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => { setMessageMenu(null); onCreateTaskFromMessage(messageMenu.message, channel.name); }}>
              <Icon name="check-square" size={18} /><Text style={styles.strong}>{uiCopy("Tạo công việc")}</Text>
            </Pressable>}
            {messageMenu?.canPin && <Pressable accessibilityRole="button" style={groupStyles.menuAction} disabled={pins.saving}
              onPress={() => changePin(messageMenu.message, !menuPinned, () => setMessageMenu(null))}>
              <Icon name="bookmark" size={18} /><Text style={styles.strong}>{menuPinned ? uiCopy("Bỏ ghim") : uiCopy("Ghim cho cả kênh")}</Text>
            </Pressable>}
            {messageMenu?.canRecall && <Pressable accessibilityRole="button" style={groupStyles.menuAction}
              onPress={() => onRecallMessage(messageMenu.message.messageId, () => setMessageMenu(null))}>
              <Icon name="corner-up-left" size={18} color={colors.dangerDark} /><Text style={[styles.strong, { color: colors.dangerDark }]}>{uiCopy("Thu hồi tin nhắn")}</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" onPress={() => setMessageMenu(null)} style={groupStyles.menuAction}>
              <Icon name="x" size={18} /><Text style={styles.strong}>{uiCopy("Đóng")}</Text>
            </Pressable>
          </View>
          <Pressable style={styles.modalDismissArea} onPress={() => setMessageMenu(null)} accessibilityElementsHidden importantForAccessibility="no" />
        </View>
      </DialogModal>
    </View>
  );
}

export default memo(ProjectChatTab);
