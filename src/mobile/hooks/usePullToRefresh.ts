import { useCallback, useRef, useState } from "react";

import type { ChatContact } from "../types/api.ts";
import type { MainView } from "../types/index.ts";
import type { useChat } from "./useChat.ts";

type Refresh = () => Promise<unknown>;

export type PullSources = {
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
 * Picks the reload a pull gesture runs for the current screen: the same one its
 * refresh button runs. Returns null where the screen has no refresh.
 */
export function pullRefreshAction(sources: PullSources, screenRefresh: () => Refresh | null): Refresh | null {
  const { mainView, chatSection, directContact, chat, runAction } = sources;
  const reported = (run: Refresh): Refresh => () => new Promise<void>((done) => runAction(() => run().finally(done)));
  return mainView === "calendar" ? sources.reloadCalendar
    : mainView === "projects" ? sources.reloadProjects
    : mainView === "myTasks" || mainView === "notifications" ? () => screenRefresh()?.() ?? Promise.resolve()
    : mainView !== "messages" ? null
    : chatSection === "projects" ? sources.reloadProjects
    : directContact ? reported(() => chat.openDirectConversation(directContact))
    : reported(chat.loadDirectConversations);
}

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
  const action = pullRefreshAction(sources, () => screenRefresh.current);
  const onRefresh = async () => {
    if (!action) return;
    setRefreshing(true);
    try { await action(); } finally { setRefreshing(false); }
  };
  return { enabled: !!action, refreshing, onRefresh, registerScreenRefresh };
}
