import type { ChatGroup, StoredMessage } from "../domain/chat.ts";
import type { User } from "../types/api.ts";

export function groupMessagesForDisplay(
  messages: StoredMessage[],
  group: ChatGroup | null,
  currentUserId: string,
) {
  if (!group) return [];
  const rowsByMessage = new Map<string, StoredMessage[]>();
  for (const row of messages) {
    const message = row.message;
    if (message.groupId !== group.id) continue;
    const outgoing = message.senderId === currentUserId;
    if (outgoing && !group.members.includes(message.receiverId)) continue;
    const key = outgoing
      ? `${message.messageId}:${message.senderId}`
      : `${message.messageId}:${message.senderId}:${message.receiverId}`;
    rowsByMessage.set(key, [...(rowsByMessage.get(key) || []), row]);
  }
  return [...rowsByMessage.values()].sort(
    (left, right) =>
      left[0].message.timestamp - right[0].message.timestamp ||
      left[0].message.messageId.localeCompare(right[0].message.messageId),
  );
}

export function latestGroupMessage(messages: StoredMessage[], groupId: string) {
  return messages
    .filter((row) => row.message.groupId === groupId)
    .sort(
      (left, right) =>
        left.message.timestamp - right.message.timestamp ||
        left.message.messageId.localeCompare(right.message.messageId),
    )
    .at(-1);
}

export function groupDeliveryLabel(rows: StoredMessage[], outgoing: boolean) {
  if (!outgoing || !rows.length) return undefined;
  const total = rows.length;
  if (rows.every((row) => row.status === "read")) return `Đã xem ${total}/${total}`;

  const failed = rows.filter((row) => row.status === "failed").length;
  if (failed === total) return "Không giao được";
  const sent = rows.some(
    (row) => row.status !== "pending" && row.status !== "failed",
  );
  const status = sent ? "Đã gửi" : "Đang gửi";
  return failed ? `${status} · ${failed} lỗi` : status;
}

export function userName(members: User[], userId: string) {
  return members.find((member) => member._id === userId)?.name || "Thành viên";
}

export function messagePreview(
  row: StoredMessage | undefined,
  members: User[],
  currentUserId: string,
) {
  if (!row) return "Chưa có tin nhắn";
  const message = row.message;
  const prefix =
    message.senderId === currentUserId
      ? "Bạn: "
      : `${userName(members, message.senderId)}: `;
  if (message.attachments?.length)
    return `${prefix}📎 ${message.attachments[0].name}`;
  return `${prefix}${message.recalledAt ? "Tin nhắn đã thu hồi" : message.body || "Tin nhắn mới"}`;
}
