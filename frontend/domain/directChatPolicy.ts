import { uiCopy } from "../services/language.ts";
import {
  isDirectMessageBetween,
  type MessageStatus,
  type StoredMessage,
} from "./chat.ts";

export function directMessagesForContact(
  rows: StoredMessage[],
  currentUserId: string,
  contactUserId: string,
) {
  return rows
    .filter((row) =>
      isDirectMessageBetween(row.message, currentUserId, contactUserId),
    )
    .sort(compareMessageOrder);
}

function compareMessageOrder(left: StoredMessage, right: StoredMessage) {
  return left.message.timestamp - right.message.timestamp ||
    left.message.messageId.localeCompare(right.message.messageId) ||
    left.message.senderId.localeCompare(right.message.senderId) ||
    left.message.receiverId.localeCompare(right.message.receiverId);
}

export function hasNewDirectIncomingMessage(previous: StoredMessage[], current: StoredMessage[], contactId: string) {
  const latest = previous.at(-1);
  if (!latest) return false;

  const latestTimestamp = latest.message.timestamp;
  const knownIncoming = new Set(previous.filter(({ message }) => message.senderId === contactId)
    .map(({ message }) => message.messageId));
  return current.some(({ message }) => message.senderId === contactId && !message.recalledAt &&
    message.timestamp >= latestTimestamp && !knownIncoming.has(message.messageId));
}

export function latestDirectMessagesByContact(rows: StoredMessage[], currentUserId: string) {
  const latest = new Map<string, StoredMessage>();
  for (const row of rows) {
    const { message } = row;
    const contactId = message.senderId === currentUserId ? message.receiverId : message.senderId;
    if (contactId === currentUserId || !isDirectMessageBetween(message, currentUserId, contactId)) continue;
    const previous = latest.get(contactId);
    if (!previous || compareMessageOrder(previous, row) < 0) latest.set(contactId, row);
  }
  return latest;
}

const outgoingStatusLabels: Record<MessageStatus, string> = {
  pending: "Đang gửi",
  queued: "Đã gửi",
  sent: "Đã gửi",
  delivered: "Đã gửi",
  read: "Đã xem",
  failed: "Gửi thất bại",
  received: "Đã gửi",
};

export function directMessageStatusLabel(
  status: MessageStatus,
  outgoing: boolean,
) {
  return outgoing ? uiCopy(outgoingStatusLabels[status]) : undefined;
}

export function canSendDirect(
  body: string,
  contactUserId: string | undefined,
  sending: boolean,
) {
  const length = body.trim().length;
  return !!contactUserId && !sending && length > 0 && length <= 4000;
}
