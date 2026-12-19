import type { ChatUnread } from "../../../shared/chatUnread.ts";
import type { StoredMessage } from "../../domain/chat.ts";
import {
  ApiError,
  persistDirectChatMessage,
  persistGroupChatMessage,
  syncStoredChatMessages,
} from "../api.ts";
import type { MobileStore } from "../storage/mobileStore.ts";

type OutboxStore = Pick<MobileStore,
  "listChatOutbox" | "put" | "deleteGroupDeliveries" | "removeChatOutbox" | "list" | "mark"
>;
type SyncStore = Pick<MobileStore, "getChatSyncCursor" | "setChatSyncCursor" | "put">;

export function isChatRejection(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 &&
    ![401, 408, 425, 429].includes(error.status);
}

// A manual send can race a background flush. Serialize by account store and
// read the queue again after the previous send, including newly queued items.
const pending = new WeakMap<OutboxStore, Promise<number>>();
export function flushChatOutbox(local: OutboxStore, active = () => true): Promise<number> {
  const previous = pending.get(local);
  const run = async () => active() ? drain(local, active) : 0;
  const next = previous ? previous.then(run, run) : run();
  pending.set(local, next);
  return next.finally(() => { if (pending.get(local) === next) pending.delete(local); });
}

/** Keep transient failures queued; permanent rejection fails all local deliveries. */
async function drain(local: OutboxStore, active: () => boolean): Promise<number> {
  const queued = await local.listChatOutbox();
  let sent = 0;
  for (const item of queued) {
    if (!active()) break;
    try {
      if (item.targetKind === "direct") {
        const row = await persistDirectChatMessage(item.targetId, item.payload);
        await local.put(row);
      } else {
        const rows = await persistGroupChatMessage(item.targetId, item.payload);
        await local.deleteGroupDeliveries(item.payload.messageId, item.targetId);
        for (const row of rows) await local.put(row);
      }
      await local.removeChatOutbox(item.id);
      sent++;
    } catch (caught) {
      if (isChatRejection(caught)) {
        const affected = (await local.list()).filter(
          row => row.message.messageId === item.payload.messageId,
        );
        for (const row of affected) {
          await local.mark(row.message.messageId, row.message.receiverId, "failed");
        }
        await local.removeChatOutbox(item.id);
      }
      throw caught;
    }
  }
  return sent;
}

/** Advance each cursor only after its complete page has reached local storage. */
export async function pullChatMessages(
  local: SyncStore,
  active = () => true,
  beforeSave?: (row: StoredMessage, initialHistory: boolean) => Promise<void>,
  onUnread?: (unread: ChatUnread) => void,
) {
  let cursor = await local.getChatSyncCursor();
  const initialHistory = !cursor;
  const received: StoredMessage[] = [];
  for (let pageNumber = 0; pageNumber < 10 && active(); pageNumber++) {
    const page = await syncStoredChatMessages(cursor);
    if (!active()) break;
    for (const row of page.items) {
      if (beforeSave) await beforeSave(row, initialHistory);
      await local.put(row);
      received.push(row);
    }
    cursor = page.nextCursor;
    await local.setChatSyncCursor(cursor);
    if (page.unread && active()) onUnread?.(page.unread);
    if (!page.hasMore) break;
  }
  return received;
}
