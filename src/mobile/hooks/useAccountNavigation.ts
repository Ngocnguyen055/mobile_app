import { useEffect, useRef, useState } from "react";

import type { AccountPage } from "../screens/AccountScreen.tsx";
import type { NotificationFilter } from "../screens/NotificationsScreen.tsx";
import { getNotifications } from "../services/api/notifications.ts";
import type { MainView } from "../types/index.ts";

export function useAccountNavigation(mainView: MainView, selectView: (view: MainView) => void) {
  const [accountPage, setAccountPage] = useState<AccountPage>("home");
  const [notificationFilter, setNotificationFilter] = useState<NotificationFilter>("all");
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [remindersFromInbox, setRemindersFromInbox] = useState(false);
  const notificationOrigin = useRef<MainView>("calendar");

  useEffect(() => {
    if (mainView === "notifications") return;
    let active = true;
    const refresh = async () => {
      try {
        const items = await getNotifications();
        if (active) setHasUnreadNotifications(items.some((item) => !item.readAt));
      } catch {
        // Keep the last known indicator while the API is temporarily unavailable.
      }
    };
    void refresh();
    const timer = setInterval(refresh, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [mainView]);

  const openAccountPage = (page: AccountPage) => {
    setRemindersFromInbox(false);
    setAccountPage(page);
    selectView("account");
  };

  const openNotifications = () => {
    notificationOrigin.current = mainView;
    setNotificationFilter("all");
    selectView("notifications");
  };

  const openInboxSettings = () => {
    setRemindersFromInbox(true);
    setAccountPage("reminders");
    selectView("account");
  };

  const backFromAccount = () => {
    if (accountPage === "reminders" && remindersFromInbox) {
      setRemindersFromInbox(false);
      setAccountPage("home");
      selectView("notifications");
    } else {
      openAccountPage(accountPage === "help" || accountPage === "settings" ? "home" : "settings");
    }
  };

  const selectBottomTab = (view: MainView) => {
    if (view === "account") openAccountPage("home");
    else selectView(view);
  };

  return {
    accountPage, backFromAccount, openAccountPage, notificationFilter, setNotificationFilter,
    hasUnreadNotifications, setHasUnreadNotifications,
    openNotifications, openInboxSettings, selectBottomTab,
    closeNotifications: () => selectView(notificationOrigin.current),
    bottomView: mainView === "notifications" ? notificationOrigin.current : mainView,
  };
}
