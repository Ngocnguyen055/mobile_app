import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { isUnread, markAllNotificationsRead, markNotificationRead } from "../domain/notifications.ts";
import { getNotifications, readAllNotifications, readNotification } from "../services/api.ts";
import type { InboxNotification } from "../types/api.ts";

const POLL_INTERVAL_MS = 15_000;

const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

/**
 * Notification inbox state: loads on open, polls every 15 seconds while the app
 * is in the foreground, and marks notifications read on the server.
 *
 * Actions started through `run` happen one at a time; while one runs, polling
 * pauses and any reply from an older load is ignored.
 */
export function useNotificationInbox({ onOpen, onError, onUnreadChange }: {
  onOpen: (notification: InboxNotification) => Promise<unknown>;
  onError: (error: string) => void;
  onUnreadChange: (hasUnread: boolean) => void;
}) {
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  /** Increases on every load or action, so a slower, older load cannot overwrite newer data. */
  const request = useRef(0);
  const mutating = useRef(false);

  const update = (next: InboxNotification[]) => {
    setItems(next);
    onUnreadChange(next.some(isUnread));
  };

  const load = async () => {
    const sequence = ++request.current;
    const next = await getNotifications();
    if (sequence !== request.current) return;
    update(next);
    setLoaded(true);
  };

  /** Runs one user action at a time, shows the spinner, and reports errors. */
  const run = async (action: () => Promise<unknown>) => {
    if (busy || mutating.current) return;
    mutating.current = true;
    request.current++;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };

  const markRead = async (item: InboxNotification) => {
    if (isUnread(item)) {
      await readNotification(item._id);
      update(markNotificationRead(items, item._id, new Date().toISOString()));
    }
    if (item.project) await onOpen(item);
  };

  const markAllRead = async () => {
    await readAllNotifications();
    update(markAllNotificationsRead(items, new Date().toISOString()));
  };

  useEffect(() => {
    void load().catch((error: unknown) => onError(errorMessage(error))).finally(() => setBusy(false));
    const timer = setInterval(() => {
      if (!mutating.current && AppState.currentState === "active") void load().catch(() => {});
    }, POLL_INTERVAL_MS);
    return () => { request.current++; clearInterval(timer); };
  }, []);

  return {
    items,
    unreadItems: items.filter(isUnread),
    busy,
    loaded,
    refresh: () => run(load),
    open: (item: InboxNotification) => run(() => markRead(item)),
    markAllRead: () => run(markAllRead),
  };
}
