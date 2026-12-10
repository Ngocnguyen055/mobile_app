import { useCallback, useRef, useState } from "react";

import type { ChatContact } from "../types/api.ts";
import type { MainView } from "../types/index.ts";
import type { useChat } from "./useChat.ts";

type Refresh = () => Promise<unknown>;

type PullSources = {
  mainView: MainView;
  chatSection: "direct" | "projects";
  /** Open direct conversation, if any. */
  directContact: ChatContact | null;
  reloadCalendar: Refresh;
  reloadProjects: Refresh;
  chat: Pick<ReturnType<typeof useChat>, "openDirectConversation" | "loadDirectConversations">;
  /** The app's error-reporting wrapper, so chat reloads show errors exactly as the refresh button does. */
  runAction: (action: Refresh) => void;
};

/**
 * Pull-to-refresh for the shared app scroll view. It only picks which existing
 * reload to run for the current screen (the same one its refresh button runs)
 * and tracks the spinner. Screens that load their own data register their
 * reload through registerScreenRefresh.
 */
export function usePullToRefresh(sources: PullSources) {
  const [refreshing, setRefreshing] = useState(false);
  const screenRefresh = useRef<Refresh | null>(null);
  const registerScreenRefresh = useCallback((refresh: Refresh | null) => {
    screenRefresh.current = refresh;
  }, []);
  const { mainView, chatSection, directContact, chat, runAction } = sources;
  const reported = (run: Refresh): Refresh => () => new Promise<void>((done) => runAction(() => run().finally(done)));
  const action: Refresh | null = mainView === "calendar" ? sources.reloadCalendar
    : mainView === "projects" ? sources.reloadProjects
    : mainView === "myTasks" || mainView === "notifications" ? () => screenRefresh.current?.() ?? Promise.resolve()
    : mainView !== "messages" ? null
    : chatSection === "projects" ? sources.reloadProjects
    : directContact ? reported(() => chat.openDirectConversation(directContact))
    : reported(chat.loadDirectConversations);
  const onRefresh = async () => {
    if (!action) return;
    setRefreshing(true);
    try { await action(); } finally { setRefreshing(false); }
  };
  return { enabled: !!action, refreshing, onRefresh, registerScreenRefresh };
}
