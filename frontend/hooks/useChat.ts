import { uiCopy } from "../services/language.ts";
import type { PreviewFile } from "../components/ui/AttachmentPreview.tsx";
import { type MutableRefObject } from "react";
import {
  type ChatAttachment
} from "../domain/chat.ts";
import { ensureCachedChatAttachment } from "../services/attachmentCache.ts";
import { recallStoredMessage } from "../services/api/chat.ts";
import type { Project, User } from "../types/api.ts";
import { useChatState } from "./chat/useChatState.ts";
import { useChatSync } from "./chat/useChatSync.ts";
import { useDirectChat } from "./chat/useDirectChat.ts";
import { useProjectChat } from "./chat/useProjectChat.ts";
import { errorMessage } from "../utils/errors.ts";
import { useDialog } from "../components/ui/DialogProvider.tsx";
export { chatGroupForProject } from "../domain/projectChat.ts";
type UseChatOptions = {
  user: User | null;
  projectRef: MutableRefObject<Project | null>;
  onError: (message: string) => void;
  onPreviewFile: (file: PreviewFile) => void;
};

/** Compose chat flows while retaining the controller used by screens. */
export function useChat({ user, projectRef, onError, onPreviewFile }: UseChatOptions) {
  const { show: showDialog } = useDialog();
  const state = useChatState();
  const sync = useChatSync({ state, user });
  const direct = useDirectChat({ state, sync, user, onError });
  const projectChat = useProjectChat({ state, sync, user, projectRef });
  const {
    groups,
    group,
    setGroup,
    setProjectGroups,
    messageBody,
    setMessageBody,
    messages,
    setMessages,
    logs,
    chatContacts,
    chatContactsLoading,
    chatContactsReady,
    chatSearch,
    chatSearchResults,
    chatSearchStatus,
    blockedUserIds,
    directContact,
    directMessages,
    directMessageBody,
    setDirectMessageBody,
    directOpening,
    directSending,
    directUploading,
    groupUploading,
    groupConversationOpen,
    directInfoVisible,
    setDirectInfoVisible,
    disposeChat,
    resetChatState,
  } = state;
  const { initializeChat } = sync;
  const {
    closeDirectConversation,
    loadDirectConversations,
    searchDirectUsers,
    changeChatSearch,
    openDirectConversation,
    sendDirectMessage,
    confirmChangeDirectBlock,
    confirmDeleteDirectConversation,
    showDirectConversationActions,
    pickAndSendDirectAttachments,
  } = direct;
  const {
    selectProjectGroup,
    closeProjectGroupConversation,
    createProjectGroup,
    deleteProjectGroup,
    ensureGroup,
    sendChat,
    pickAndSendGroupAttachments,
  } = projectChat;
  const downloadChatAttachment = async (attachment: ChatAttachment) => {
    if (!user?._id) throw new Error(uiCopy("Bạn cần đăng nhập để mở tệp."));
    const uri = await ensureCachedChatAttachment(user._id, attachment);
    onPreviewFile({ userId: user._id, uri, name: attachment.name, mime: attachment.mime });
  };
  const confirmRecallMessage = (messageId: string, onConfirmed?: () => void) => showDialog(
    uiCopy("Thu hồi tin nhắn?"),
    uiCopy("Nội dung và tệp sẽ được gỡ khỏi cuộc trò chuyện của mọi người sau khi đồng bộ."),
    [{ text: uiCopy("Hủy"), style: "cancel" }, {
      text: uiCopy("Thu hồi"), style: "destructive", onPress: () => { void (async () => {
        onConfirmed?.();
        try {
          const local = state.store.current;
          const rows = await recallStoredMessage(messageId);
          if (!local || state.store.current !== local) return;
          await Promise.all(rows.map((row) => local.put(row)));
          await sync.refreshChatViews();
        } catch (cause) {
          onError(errorMessage(cause, uiCopy("Chưa thu hồi được tin nhắn.")));
        }
      })(); },
    }],
  );

  return {
    onIncoming: state.onIncoming,
    unread: sync.unread,
    markVisible: sync.markVisible,
    groups,
    group,
    setGroup,
    setProjectGroups,
    messageBody,
    setMessageBody,
    messages,
    setMessages,
    logs,
    chatContacts,
    chatContactsLoading,
    chatContactsReady,
    chatSearch,
    chatSearchResults,
    chatSearchStatus,
    blockedUserIds,
    directContact,
    directMessages,
    directMessageBody,
    setDirectMessageBody,
    directOpening,
    directSending,
    directUploading,
    groupUploading,
    groupConversationOpen,
    directInfoVisible,
    setDirectInfoVisible,
    initializeChat,
    disposeChat,
    resetChatState,
    closeDirectConversation,
    loadDirectConversations,
    searchDirectUsers,
    changeChatSearch,
    openDirectConversation,
    sendDirectMessage,
    confirmChangeDirectBlock,
    confirmDeleteDirectConversation,
    showDirectConversationActions,
    pickAndSendDirectAttachments,
    pickAndSendGroupAttachments,
    downloadChatAttachment,
    confirmRecallMessage,
    selectProjectGroup,
    closeProjectGroupConversation,
    createProjectGroup,
    deleteProjectGroup,
    ensureGroup,
    sendChat,
  };
}
