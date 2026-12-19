import { channelCallRingMs } from "../../shared/channelCall.ts";
import type { ChatMessage, StoredMessage } from "./chat.ts";

type IncomingCall = ChatMessage & { call: NonNullable<ChatMessage["call"]> };

export function incomingCallQueue(rows: readonly StoredMessage[], { userId, dismissed, presentedId, blockedUserIds = [], now = Date.now() }: {
  userId: string;
  dismissed: ReadonlySet<string>;
  presentedId?: string;
  blockedUserIds?: readonly string[];
  now?: number;
}) {
  const queue: IncomingCall[] = [];
  for (const { message } of rows) {
    const { call, groupId, senderId } = message;
    if (message.type !== "call" || !call || call.endedAt !== undefined ||
      message.receiverId !== userId || senderId === userId || dismissed.has(message.messageId) ||
      now >= message.timestamp + channelCallRingMs) continue;
    const canRing = call.kind === "direct" ? !groupId && !blockedUserIds.includes(senderId) : !!groupId;
    if (canRing) queue.push({ ...message, call });
  }
  return queue.sort((first, second) =>
    Number(second.messageId === presentedId) - Number(first.messageId === presentedId) ||
    first.timestamp - second.timestamp || first.messageId.localeCompare(second.messageId));
}


export function isIncomingChat({ message, status }: StoredMessage, userId: string, since: number) {
  return status === "received" && message.receiverId === userId && message.senderId !== userId
    && message.type !== "call" && !message.recalledAt && message.timestamp >= since;
}

export function chatAlerts(
  rows: StoredMessage[], visible: { directId?: string; groupId?: string },
  blocked: readonly string[],
) {
  const latest = new Map<string, StoredMessage["message"]>();
  for (const { message } of rows) {
    const { groupId, senderId } = message;
    if (groupId ? groupId === visible.groupId : senderId === visible.directId || blocked.includes(senderId)) continue;
    const key = groupId ? "group:" + groupId : "direct:" + senderId;
    if ((latest.get(key)?.timestamp ?? -1) <= message.timestamp) latest.set(key, message);
  }
  return latest;
}
