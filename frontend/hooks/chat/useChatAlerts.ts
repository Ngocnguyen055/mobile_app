import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { chatAlerts } from "../../domain/chatAlerts.ts";
import type { AppRouterProps } from "../../screens/appRouterTypes.ts";
import { loadChatUser, loadProjectChatGroups } from "../../services/api/chat.ts";
import { uiCopy } from "../../services/language.ts";
import type { Project } from "../../types/api.ts";

const channelId = "daymate-messages";

type Options = Pick<AppRouterProps, "onOpenProject" | "onSelectProjectTab" | "runAction"> & {
  userId: string;
  chat: AppRouterProps["chatController"];
  projects: Project[];
  allowed: boolean;
  directId?: string;
  groupId?: string;
  openSection: (section: "direct" | "projects") => void;
};

export function useChatAlerts(options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const { userId, chat, allowed } = options;
  const incoming = chat.onIncoming;
  useEffect(() => {
    if (!allowed) return;
    const channel = Platform.OS === "android"
      ? Notifications.setNotificationChannelAsync(channelId, {
        name: uiCopy("Tin nhắn"), importance: Notifications.AndroidImportance.HIGH,
        sound: "default", lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      }).then(() => true, () => false)
      : Promise.resolve(true);
    let active = true;
    incoming.current = (rows) => {
      void channel.then(async (ready) => {
        if (!ready || !active) return;
        const current = latest.current;
        const visible = AppState.currentState === "active" ? current : {};
        const alerts = chatAlerts(rows, visible, current.chat.blockedUserIds);
        for (const [key, message] of alerts) {
          if (!active || latest.current.userId !== userId) return;
          const { senderId, groupId } = message;
          const group = current.chat.groups.find((item) => item.id === groupId);
          const project = groupId ? current.projects.find((item) =>
            item._id === group?.projectId || item.chatGroupId === groupId) : undefined;
          const contact = current.chat.chatContacts.find((item) => item.id === senderId);
          const title = groupId ? project?.name ?? uiCopy("Kênh dự án") : contact?.name ?? "DayMate";
          await Notifications.scheduleNotificationAsync({
            identifier: "chat:" + userId + ":" + key,
            content: {
              title, body: group ? "#" + group.name + " · " + uiCopy("Tin nhắn mới") : uiCopy("Tin nhắn mới"),
              sound: "default",
              data: { kind: "chat", userId, senderId, groupId: groupId ?? "", projectId: group?.projectId ?? project?._id ?? "" },
            },
            trigger: Platform.OS === "android" ? { channelId } : null,
          });
        }
      }).catch(() => { /* A disabled system channel must not interrupt chat sync. */ });
    };
    return () => { active = false; incoming.current = () => {}; };
  }, [userId, allowed, incoming]);

  useEffect(() => {
    let active = true;
    const open = (response: Notifications.NotificationResponse) => {
      const { kind, userId: recipient, senderId, groupId, projectId } = response.notification.request.content.data;
      if (kind !== "chat" || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      Notifications.clearLastNotificationResponse();
      if (recipient !== userId || typeof senderId !== "string") return;
      const current = latest.current;
      current.runAction(async () => {
        if (!groupId) {
          current.openSection("direct");
          const contact = current.chat.chatContacts.find((item) => item.id === senderId) ?? await loadChatUser(senderId);
          if (active) await current.chat.openDirectConversation(contact);
          return;
        }
        if (typeof projectId !== "string" || !projectId) return current.openSection("projects");
        const group = (await loadProjectChatGroups(projectId)).find((item) => item.id === groupId);
        if (!active) return;
        if (!group) return current.openSection("projects");
        await current.onOpenProject(projectId);
        if (!active) return;
        current.chat.setGroup(group);
        current.onSelectProjectTab("chat");
      });
    };
    const listener = Notifications.addNotificationResponseReceivedListener(open);
    const response = Notifications.getLastNotificationResponse();
    if (response) open(response);
    return () => { active = false; listener.remove(); };
  }, [userId]);
}
