import { AppState } from "react-native";
import { useEffect, useRef, useState } from "react";
import type { ChatUnread } from "../../../shared/chatUnread.ts";
import { isIncomingChat } from "../../domain/chatAlerts.ts";
import { uiCopy } from "../../services/language.ts";
import {
  type StoredMessage
} from "../../domain/chat.ts";
import { loadChatUser, markStoredChatMessagesRead } from "../../services/api.ts";
import { flushChatOutbox as flushOutbox, isChatRejection, pullChatMessages } from "../../services/chat/persistence.ts";
import { MobileStore } from "../../services/local.ts";
import type { User } from "../../types/api.ts";
import type { useChatState } from "./useChatState.ts";
import { errorMessage } from "../../utils/errors.ts";
type Options = {
  state: ReturnType<typeof useChatState>;
  user: User | null
};
const emptyUnread: ChatUnread = { directIds: [], channels: [] };

export function useChatSync({ state, user }: Options) {
  const sessionStart = useRef(0);
  const pendingReads = useRef(new WeakMap<MobileStore, Set<string>>());
  const [unreadScope, setUnreadScope] = useState<{ userId: string; unread: ChatUnread }>();
  const {
    setMessages,
    setLogs,
    setChatContacts,
    setChatContactsLoading,
    setChatContactsReady,
    setBlockedUserIds,
    setDirectMessages,
    store,
    directContactRef,
    chatSyncTimer,
    chatSyncing,
  } = state;

  const refreshChatViews = async () => {
    const local = store.current;
    if (!local) return;
    const history = await local.list();
    if (store.current !== local) return;
    setMessages(history);
    const selected = directContactRef.current;
    if (selected) {
      const rows = await local.listDirect(selected.id);
      if (store.current === local && directContactRef.current?.id === selected.id) setDirectMessages(rows);
    }
  };

  const flushChatOutbox = async () => {
    const local = store.current;
    return local ? flushOutbox(local, () => store.current === local) : 0;
  };

  const rememberContactsFromMessages = async (rows: StoredMessage[]) => {
    const local = store.current;
    const currentUserId = user?._id;
    if (!local || !currentUserId) return;
    const known = new Set(
      (await local.listDirectContacts()).map((contact) => contact.userId),
    );
    const missing = new Set<string>();
    for (const row of rows) {
      const message = row.message;
      if (message.groupId) continue;
      const otherId: string =
        message.senderId === currentUserId
          ? message.receiverId
          : message.senderId;
      if (otherId !== currentUserId && !known.has(otherId))
        missing.add(otherId);
    }
    for (const userId of missing) {
      if (store.current !== local) return;
      try {
        const contact = await loadChatUser(userId);
        if (store.current !== local) return;
        await local.saveDirectContact({
          userId: contact.id,
          name: contact.name,
          email: contact.email,
          updatedAt: Date.now(),
        });
        if (store.current !== local) return;
        setChatContacts((current) =>
          current.some((item) => item.id === contact.id)
            ? current
            : [contact, ...current],
        );
      } catch {
        /* The message remains available even if profile lookup is temporary. */
      }
    }
  };

  const flushReadReceipts = async (local: MobileStore, userId: string) => {
    const queued = pendingReads.current.get(local);
    if (!queued?.size) return false;
    const batch = [...queued];
    let changed = false;
    for (let offset = 0; offset < batch.length && store.current === local; offset += 100) {
      const ids = batch.slice(offset, offset + 100);
      try {
        await markStoredChatMessagesRead(ids);
        if (store.current !== local) return changed;
        await Promise.all(ids.map((id) => local.mark(id, userId, "read")));
        ids.forEach((id) => queued.delete(id));
        changed = true;
      } catch {
        // Keep receipts queued while a temporary failure is being retried.
        break;
      }
    }
    return changed;
  };

  /** `quiet` skips re-reading SQLite and re-rendering when nothing was sent or received. */
  const syncPersistentChat = async ({ quiet = false }: { quiet?: boolean } = {}) => {
    const local = store.current;
    if (!local || chatSyncing.current) return;
    chatSyncing.current = true;
    try {
      let flushed = 0;
      try {
        flushed = await flushChatOutbox();
      } catch (caught) {
        // A permanent rejection marks local deliveries as failed: show that state.
        if (store.current !== local) return;
        if (isChatRejection(caught)) await refreshChatViews();
        throw caught;
      }
      if (store.current !== local) return;
      const userId = user?._id;
      const marked = userId ? await flushReadReceipts(local, userId) : false;
      if (store.current !== local) return;
      const incoming: StoredMessage[] = [];
      const received = await pullChatMessages(local, () => store.current === local, async (row, initialHistory) => {
        if (!user || !isIncomingChat(row, user._id, initialHistory ? sessionStart.current : 0)) return;
        if (!await local.has(row.message.messageId, row.message.senderId)) incoming.push(row);
      }, (unread) => {
        if (!userId) return;
        setUnreadScope((current) => current?.userId === userId &&
          JSON.stringify(current.unread) === JSON.stringify(unread) ? current : { userId, unread });
      });
      if (store.current !== local) return;
      if (incoming.length) state.onIncoming.current(incoming);
      if (received.length) await rememberContactsFromMessages(received);
      if (store.current !== local) return;
      if (!quiet || marked || flushed > 0 || received.length > 0) await refreshChatViews();
    } finally {
      if (store.current === local) chatSyncing.current = false;
    }
  };

  useEffect(() => {
    if (!user) return;
    const listener = AppState.addEventListener("change", (next) => {
      if (next === "active") void syncPersistentChat({ quiet: true }).catch(() => {});
    });
    return () => listener.remove();
  }, [user?._id]);

  const initializeChat = async (me: User, isCancelled: () => boolean) => {
    sessionStart.current = Date.now();
    const id = me._id || me.id!;
    const local = new MobileStore(id);
    store.current = local;
    setChatContactsLoading(true);
    try {
      const [history, cachedContacts, cachedBlocked] = await Promise.all([
        local.list(),
        local.listDirectContacts(),
        local.listDirectBlocked(),
      ]);
      if (!isCancelled() && store.current === local) {
        setMessages(history);
        setChatContacts(
          cachedContacts.map((contact) => ({
            id: contact.userId,
            name: contact.name,
            email: contact.email,
          })),
        );
        setChatContactsReady(true);
        setBlockedUserIds(cachedBlocked);
        if (chatSyncTimer.current) clearInterval(chatSyncTimer.current);
        void syncPersistentChat().catch((caught) =>
          setLogs((current) => [
            uiCopy("Đồng bộ chat tạm gián đoạn: {0}", errorMessage(caught)),
            ...current,
          ].slice(0, 100)),
        );
        chatSyncTimer.current = setInterval(() => {
          if (AppState.currentState !== "active") return;
          void syncPersistentChat({ quiet: true }).catch(() => {
            /* A queued message remains in SQLite until the API is reachable. */
          });
        }, 3_000);
      }
    } finally {
      if (!isCancelled() && store.current === local)
        setChatContactsLoading(false);
    }
  };

  const markVisible = (rows: readonly StoredMessage[]) => {
    const local = store.current;
    const userId = user?._id;
    if (!local || !userId || AppState.currentState !== "active") return;
    const queued = pendingReads.current.get(local) ?? new Set<string>();
    pendingReads.current.set(local, queued);
    const previousSize = queued.size;
    for (const { message, status } of rows) {
      if (status === "received" && message.receiverId === userId && message.senderId !== userId &&
        !message.recalledAt && message.type !== "call") queued.add(message.messageId);
    }
    if (queued.size > previousSize) void syncPersistentChat({ quiet: true }).catch(() => {});
  };

  const unread = unreadScope?.userId === user?._id && unreadScope ? unreadScope.unread : emptyUnread;
  return { refreshChatViews, flushChatOutbox, syncPersistentChat, initializeChat, unread, markVisible };
}
