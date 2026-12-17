import { uiCopy } from "../../services/language.ts";
import * as DocumentPicker from "expo-document-picker";
import { useRef, type MutableRefObject } from "react";
import {
  type ChatAttachment,
  type ChatGroup,
  type ChatMessage
} from "../../domain/chat.ts";
import { chatGroupForProject } from "../../domain/projectChat.ts";
import {
  createProjectChatGroup,
  deleteProjectChatGroup,
  loadProjectChatGroups,
  markStoredChatMessagesRead,
  uploadGroupChatAttachments,
} from "../../services/api.ts";
import { createPersistentInput } from "../../services/chat/messageInput.ts";
import { isChatRejection } from "../../services/chat/persistence.ts";
import type { Project, User } from "../../types/api.ts";
import { selectedAttachmentValidationError } from "../../utils/attachments.ts";
import type { useChatState } from "./useChatState.ts";
import type { useChatSync } from "./useChatSync.ts";
import { useDialog } from "../../components/ui/DialogProvider.tsx";
type Options = {
  state: ReturnType<typeof useChatState>;
  sync: ReturnType<typeof useChatSync>;
  user: User | null;
  projectRef: MutableRefObject<Project | null>
};
export function useProjectChat({
  state,
  sync,
  user,
  projectRef,
}: Options) {
  const { show: showDialog } = useDialog();
  const sending = useRef(false);
  const {
    groups,
    messageBody,
    clearSentGroupDraft,
    setLogs,
    groupUploading,
    setGroupUploading,
    setGroupConversationOpen,
    groupRef,
    store,
    setGroup,
    setProjectGroups,
  } = state;

  const { refreshChatViews, flushChatOutbox, syncPersistentChat } = sync;
  const markGroupRead = async (selected: ChatGroup) => {
    const local = store.current;
    if (!local) return;
    const unread = (await local.list())
      .filter(
        (row) =>
          row.message.groupId === selected.id &&
          row.message.senderId !== user?._id,
      )
      .map((row) => row.message.messageId);
    for (let offset = 0; offset < unread.length; offset += 100)
      await markStoredChatMessagesRead(unread.slice(offset, offset + 100));
  };

  const selectProjectGroup = async (selected: ChatGroup) => {
    const currentProject = projectRef.current;
    if (!currentProject || selected.projectId !== currentProject._id)
      throw new Error(uiCopy("Nhóm chat không thuộc dự án hiện tại."));
    setGroup(selected);
    setGroupConversationOpen(true);
    try {
      await syncPersistentChat();
      if (groupRef.current?.id === selected.id) await markGroupRead(selected);
    } catch {
      /* The selected group's SQLite history remains available offline. */
    }
  };

  const closeProjectGroupConversation = () => {
    setGroupConversationOpen(false);
  };

  const ensureGroup = async () => {
    const currentProject = projectRef.current;
    if (!currentProject) return null;
    let currentGroup = groupRef.current;
    try {
      const rows = await loadProjectChatGroups(currentProject._id);
      if (projectRef.current?._id !== currentProject._id) return null;
      currentGroup = setProjectGroups(rows);
    } catch {
      if (projectRef.current?._id !== currentProject._id) return null;
      if (!currentGroup || currentGroup.projectId !== currentProject._id) {
        const fallback = chatGroupForProject(currentProject);
        setProjectGroups(fallback ? [fallback] : []);
        currentGroup = fallback;
      }
    }
    if (!currentGroup) return null;
    try {
      await syncPersistentChat();
      await markGroupRead(currentGroup);
    } catch {
      /* Project chat can still display the SQLite cache. */
    }
    return currentGroup;
  };

  const createProjectGroup = async (name: string) => {
    const currentProject = projectRef.current;
    const value = name.trim();
    if (!currentProject) throw new Error(uiCopy("Hãy mở một dự án trước."));
    if (!value) throw new Error(uiCopy("Hãy nhập tên nhóm."));
    if (currentProject.archived)
      throw new Error(uiCopy("Dự án đã lưu trữ chỉ được xem."));
    const created = await createProjectChatGroup(currentProject._id, value);
    setProjectGroups([...groups, created]);
    setGroup(created);
    setGroupConversationOpen(true);
    try {
      const rows = await loadProjectChatGroups(currentProject._id);
      setProjectGroups(rows);
      const selected = rows.find((row) => row.id === created.id) || created;
      setGroup(selected);
      return selected;
    } catch {
      return created;
    }
  };

  const deleteProjectGroup = async (selected: ChatGroup) => {
    const currentProject = projectRef.current;
    if (!currentProject || selected.projectId !== currentProject._id)
      throw new Error(uiCopy("Nhóm chat không thuộc dự án hiện tại."));
    if (selected.isDefault) throw new Error(uiCopy("Không thể xóa nhóm Chung."));
    await deleteProjectChatGroup(currentProject._id, selected.id);
    const remaining = groups.filter((row) => row.id !== selected.id);
    const fallback = setProjectGroups(remaining);
    const local = store.current;
    if (local) {
      for (const item of await local.listChatOutbox()) {
        if (item.targetKind !== "group" || item.targetId !== selected.id)
          continue;
        const affected = (await local.list()).filter(
          (row) =>
            row.message.groupId === selected.id &&
            row.message.messageId === item.payload.messageId,
        );
        for (const row of affected)
          await local.mark(
            row.message.messageId,
            row.message.receiverId,
            "failed",
          );
        await local.removeChatOutbox(item.id);
      }
    }
    try {
      return setProjectGroups(
        await loadProjectChatGroups(currentProject._id),
      );
    } catch {
      return fallback;
    }
  };

  const queueGroupMessage = async (
    expectedGroupId: string,
    body: string,
    attachments: ChatAttachment[] = [],
  ) => {
    const currentGroup = groupRef.current;
    const local = store.current;
    const senderId = user?._id;
    if (!currentGroup || !local || !senderId)
      throw new Error(uiCopy("Nhóm chưa sẵn sàng"));
    const currentProject = projectRef.current;
    if (!currentProject || currentProject.archived || currentGroup.archived)
      throw new Error(uiCopy("Dự án đã lưu trữ chỉ được xem."));
    // Queue locally first. The server authorizes the sender and resolves current recipients on delivery.
    if (currentGroup.id !== expectedGroupId || currentGroup.projectId !== currentProject._id || !currentGroup.members.includes(senderId))
      throw new Error(uiCopy("Kênh vừa thay đổi. Tin nhắn vẫn nằm trong bản nháp."));
    const input = createPersistentInput(body, attachments);
    const recipients = currentGroup.members.filter((id) => id !== senderId);
    if (!recipients.length) throw new Error(uiCopy("Nhóm chưa có người nhận khác."));
    for (const receiverId of recipients) {
      const message: ChatMessage = {
        ...input,
        senderId,
        receiverId,
        groupId: currentGroup.id,
        type: attachments.length ? "attachment" : "text",
        attachments: attachments.length ? attachments : undefined,
      };
      await local.put({ message, status: "pending" });
    }
    await local.enqueueChatOutbox({
      id: input.messageId,
      targetKind: "group",
      targetId: currentGroup.id,
      payload: input,
      createdAt: input.timestamp,
    });
    await refreshChatViews();
    try {
      await flushChatOutbox();
    } catch (caught) {
      if (isChatRejection(caught)) {
        await refreshChatViews();
        throw caught;
      }
      setLogs((current) => [
        uiCopy("Tin nhóm đã lưu trên thiết bị và sẽ tự gửi khi API hoạt động lại."),
        ...current,
      ].slice(0, 100));
    }
    await refreshChatViews();
  };

  const sendChat = async () => {
    if (!messageBody.trim()) throw new Error(uiCopy("Hãy nhập tin nhắn."));
    const id = groupRef.current?.id;
    if (!id) throw new Error(uiCopy("Kênh chưa sẵn sàng."));
    if (sending.current) return;
    sending.current = true;
    try {
      await queueGroupMessage(id, messageBody);
      clearSentGroupDraft(id, messageBody);
    } finally {
      sending.current = false;
    }
  };

  const pickAndSendGroupAttachments = async () => {
    const selectedGroup = groupRef.current;
    if (!selectedGroup) throw new Error(uiCopy("Nhóm chưa sẵn sàng."));
    if (groupUploading) return;
    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
      type: "*/*",
    });
    if (result.canceled) return;
    const validationError = await selectedAttachmentValidationError(
      0,
      result.assets,
    );
    if (validationError) {
      showDialog(uiCopy("Không thể gửi tệp"), validationError);
      return;
    }
    setGroupUploading(true);
    try {
      const attachments = await uploadGroupChatAttachments(
        selectedGroup.id,
        result.assets,
      );
      await queueGroupMessage(selectedGroup.id, messageBody, attachments);
      clearSentGroupDraft(selectedGroup.id, messageBody);
    } finally {
      setGroupUploading(false);
    }
  };

  return {
    selectProjectGroup,
    closeProjectGroupConversation,
    createProjectGroup,
    deleteProjectGroup,
    ensureGroup,
    sendChat,
    pickAndSendGroupAttachments,
  };
}
