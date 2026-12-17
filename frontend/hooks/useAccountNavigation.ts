import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { getIncomingInvitations } from "../services/api/projects.ts";

import type { AccountPage } from "../screens/AccountScreen.tsx";
import type { NotificationFilter } from "../screens/NotificationsScreen.tsx";
import { getNotifications } from "../services/api/notifications.ts";
import type { MainView } from "../types/index.ts";
import type { DayMateGuideDestination } from "../../shared/projectAnswers.ts";

export function useAccountNavigation(mainView: MainView, selectView: (view: MainView) => void, invitation: { id: string } | null) {
  const [accountPage, setAccountPage] = useState<AccountPage>("home");
  const [notificationFilter, setNotificationFilter] = useState<NotificationFilter>("all");
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [hasPendingInvitations, setHasPendingInvitations] = useState(false);
  const [remindersFromInbox, setRemindersFromInbox] = useState(false);
  const notificationOrigin = useRef<MainView>("calendar");

  useEffect(() => {
    if (invitation) setNotificationFilter("invitations");
  }, [invitation]);

  useEffect(() => {
    if (mainView === "notifications") return;
    let active = true;
    const refresh = async () => {
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      const [notifications, invitations] = await Promise.allSettled([getNotifications(), getIncomingInvitations()]);
      if (!active) return;
      if (notifications.status === "fulfilled")
        setHasUnreadNotifications(notifications.value.some((item) => !item.readAt));
      if (invitations.status === "fulfilled")
        setHasPendingInvitations(invitations.value.length > 0);
    };
    void refresh();
    const timer = setInterval(refresh, 15_000);
    const appState = AppState.addEventListener("change", (state) => { if (state === "active") void refresh(); });
    return () => {
      active = false;
      clearInterval(timer);
      appState.remove();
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

  const openGuideScreen = (destination: Exclude<DayMateGuideDestination, { area: "project" }>) => {
    if (destination.area === "account") openAccountPage(destination.page);
    else if (destination.view === "notifications") openNotifications();
    else selectBottomTab(destination.view);
  };

  return {
    accountPage, backFromAccount, openAccountPage, notificationFilter, setNotificationFilter,
    hasUnreadNotifications: hasUnreadNotifications || hasPendingInvitations,
    setHasUnreadNotifications, setHasPendingInvitations,
    openNotifications, openInboxSettings, selectBottomTab, openGuideScreen,
    closeNotifications: () => selectView(notificationOrigin.current),
    bottomView: mainView === "notifications" ? notificationOrigin.current : mainView,
  };
}
