import type { ChatCallInfo } from "../../shared/channelCall.ts";

export type ChatAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
};

export type ChatMessage = {
  messageId: string;
  sessionId: string;
  senderId: string;
  receiverId: string;
  groupId?: string | null;
  type: "text" | "attachment" | "call";
  call?: ChatCallInfo;
  timestamp: number;
  body: string;
  attachments?: ChatAttachment[];
  recalledAt?: string;
  sequence: number;
};

export type MessageStatus =
  | "pending"
  | "queued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "received";

export type StoredMessage = {
  message: ChatMessage;
  status: MessageStatus;
};

export type DirectChatContact = {
  userId: string;
  name: string;
  email: string;
  updatedAt: number;
};

export type ChatGroup = {
  id: string;
  name: string;
  isDefault: boolean;
  ownerId: string;
  members: string[];
  version: number;
  projectId: string;
  archived: boolean;
};

export function projectChannelLabel(group: Pick<ChatGroup, "isDefault" | "name">, language: "en" | "vi") {
  return group.isDefault && group.name === "Chung" && language === "en" ? "General" : group.name;
}

export type ThreadReply = { id: string; authorName: string; body: string; createdAt: string };

export type ChannelPin = Pick<ChatMessage, "messageId" | "senderId" | "body" | "timestamp"> & {
  pinnedBy: string;
  pinnedAt: string;
  attachments: ChatAttachment[];
};

const userIdPattern = /^[a-f\d]{24}$/i;

export function assertUserId(value: string) {
  if (!userIdPattern.test(value)) throw new Error("invalid user ID");
  return value;
}

export function isDirectMessageBetween(
  message: ChatMessage,
  currentUserId: string,
  otherUserId: string,
) {
  return (
    (message.type === "text" || message.type === "attachment" || message.type === "call") &&
    message.groupId == null &&
    ((message.senderId === currentUserId &&
      message.receiverId === otherUserId) ||
      (message.senderId === otherUserId &&
        message.receiverId === currentUserId))
  );
}
