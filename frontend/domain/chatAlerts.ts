import type { StoredMessage } from "./chat.ts";

export function isIncomingChat({ message, status }: StoredMessage, userId: string, since: number) {
  return status === "received" && message.receiverId === userId && message.senderId !== userId
    && !message.recalledAt && message.timestamp >= since;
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
