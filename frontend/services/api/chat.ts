import type { ChatUnread } from "../../../shared/chatUnread.ts";
import type { ChannelPin, ChatAttachment, ChatGroup, ChatMessage, StoredMessage, ThreadReply } from "../../domain/chat.ts";
import type { ChatContact } from "../../types/api.ts";
import { API_URL, api, json } from "./client.ts";
import { uploadAttachments, type UploadFile } from "./upload.ts";

const threadPath = (group: ChatGroup, message: Pick<ChatMessage, "messageId" | "senderId">) =>
  `/projects/${group.projectId}/chat-groups/${group.id}/threads/${message.messageId}/${message.senderId}`;
export const getChannelReplies = (group: ChatGroup, message: ChatMessage) =>
  api<ThreadReply[]>(threadPath(group, message));
export const sendChannelReply = (group: ChatGroup, message: ChatMessage, body: string, clientId: string) =>
  api<ThreadReply>(threadPath(group, message), json("POST", { body, clientId }));

export type CallConversation = { kind: "group"; channelId: string } | { kind: "direct"; peerId: string };

const callPath = (conversation: CallConversation) => conversation.kind === "group"
  ? `/chat/groups/${encodeURIComponent(conversation.channelId)}`
  : `/chat/direct/${encodeURIComponent(conversation.peerId)}`;

export const requestChatCall = (conversation: CallConversation, callId?: string) =>
  api<{ url: string; token: string }>(`${callPath(conversation)}/call-token`, json("POST", { callId }));

export const updateChatCallPresence = (conversation: CallConversation, participantId: string, callId?: string) =>
  api<{ callId: string }>(`${callPath(conversation)}/call-presence`, json("POST", { participantId, callId }));

export const leaveChatCall = (conversation: CallConversation, participantId: string, callId?: string) =>
  api(`${callPath(conversation)}/call-presence`, json("DELETE", { participantId, callId }));

const channelPinsPath = (channel: ChatGroup) =>
  `/projects/${channel.projectId}/chat-groups/${channel.id}/pins`;

export const loadChannelPins = (channel: ChatGroup) =>
  api<ChannelPin[]>(channelPinsPath(channel));

export const setChannelPin = (
  channel: ChatGroup,
  message: Pick<ChatMessage, "messageId" | "senderId">,
  pinned: boolean,
) => api<string>(
  `${channelPinsPath(channel)}/${message.messageId}/${message.senderId}`,
  json(pinned ? "PUT" : "DELETE"),
);
export async function searchChatUsers(email: string, signal?: AbortSignal): Promise<ChatContact[]> {
  return api<ChatContact[]>(
    `/users/search?email=${encodeURIComponent(email.trim())}`,
    { signal },
  );
}
export async function loadChatUser(userId: string): Promise<ChatContact> {
  return api<ChatContact>(`/users/${encodeURIComponent(userId)}`);
}
export async function loadBlockedChatUsers(): Promise<ChatContact[]> {
  return api<ChatContact[]>("/chat/blocks");
}
export async function setChatUserBlocked(userId: string, blocked: boolean) {
  return api(
    `/chat/blocks/${encodeURIComponent(userId)}`,
    json(blocked ? "POST" : "DELETE"),
  );
}
export function uploadChatAttachments(
  receiverId: string,
  files: UploadFile[],
) {
  return uploadAttachments<ChatAttachment[]>("/chat/attachments", { receiverId }, files);
}
export function uploadGroupChatAttachments(
  groupId: string,
  files: UploadFile[],
) {
  return uploadAttachments<ChatAttachment[]>("/chat/attachments", { groupId }, files);
}
export const chatAttachmentUrl = (attachmentId: string) =>
  `${API_URL}/chat/attachments/${encodeURIComponent(attachmentId)}`;
export type PersistedChatInput = {
  messageId: string;
  sessionId: string;
  timestamp: number;
  sequence: number;
  body: string;
  attachmentIds: string[];
};
export async function persistDirectChatMessage(
  receiverId: string,
  input: PersistedChatInput,
) {
  return api<StoredMessage>(
    "/chat/messages/direct",
    json("POST", { ...input, receiverId }),
  );
}
export async function persistGroupChatMessage(
  groupId: string,
  input: PersistedChatInput,
) {
  return api<StoredMessage[]>(
    "/chat/messages/group",
    json("POST", { ...input, groupId }),
  );
}
export async function loadProjectChatGroups(
  projectId: string,
): Promise<ChatGroup[]> {
  return api<ChatGroup[]>(
    `/projects/${encodeURIComponent(projectId)}/chat-groups`,
  );
}
export async function createProjectChatGroup(
  projectId: string,
  name: string,
): Promise<ChatGroup> {
  return api<ChatGroup>(
    `/projects/${encodeURIComponent(projectId)}/chat-groups`,
    json("POST", { name }),
  );
}
export async function deleteProjectChatGroup(
  projectId: string,
  groupId: string,
) {
  return api<{ ok: true }>(
    `/projects/${encodeURIComponent(projectId)}/chat-groups/${encodeURIComponent(groupId)}`,
    json("DELETE"),
  );
}
export type ChatSyncPage = {
  items: StoredMessage[];
  nextCursor: string | null;
  hasMore: boolean;
  unread?: ChatUnread;
};
export async function syncStoredChatMessages(cursor?: string | null) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return api<ChatSyncPage>(`/chat/messages/sync${query}`);
}
export async function markStoredChatMessagesRead(messageIds: string[]) {
  if (!messageIds.length) return { updated: 0 };
  return api<{ updated: number }>(
    "/chat/messages/read",
    json("POST", { messageIds }),
  );
}
export async function deleteStoredDirectConversation(userId: string) {
  return api<{ hidden: number }>(
    `/chat/conversations/direct/${encodeURIComponent(userId)}`,
    json("DELETE"),
  );
}
export const recallStoredMessage = (messageId: string) =>
  api<StoredMessage[]>(`/chat/messages/${encodeURIComponent(messageId)}`, json("DELETE"));
