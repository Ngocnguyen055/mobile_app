import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import NotificationItem from "../components/notifications/NotificationItem.tsx";
import ProjectInvitations from "../components/projects/ProjectInvitations.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { useNotificationInbox } from "../hooks/useNotificationInbox.ts";
import { useLanguage, useUiCopy } from "../services/language.ts";
import { styles as s } from "../styles/notifications.ts";
import { colors } from "../styles/theme.ts";
import type { InboxNotification } from "../types/api.ts";
import { dateKey, formatWeekdayDate } from "../utils/calendar.ts";

const notificationFilters = [["all", "Tất cả"], ["unread", "Chưa đọc"]] as const;
export type NotificationFilter = (typeof notificationFilters)[number][0] | "invitations";
export default function NotificationsScreen({
  onOpen,
  onError,
  onUnreadChange,
  onInvitationPendingChange,
  onInvitationJoined,
  invitationId,
  filter,
  onFilterChange,
  onRegisterRefresh,
}: {
  onOpen: (notification: InboxNotification) => Promise<unknown>;
  onError: (error: string) => void;
  onUnreadChange: (hasUnread: boolean) => void;
  onInvitationPendingChange: (pending: boolean) => void;
  onInvitationJoined: () => Promise<unknown>;
  invitationId?: string;
  filter: NotificationFilter;
  onFilterChange: (filter: NotificationFilter) => void;
  /** Lets the parent's pull-to-refresh reuse this screen's own reload. */
  onRegisterRefresh?: (refresh: (() => Promise<unknown>) | null) => void;
}) {
  const uiCopy = useUiCopy();
  const { language } = useLanguage();
  const inbox = useNotificationInbox({ onOpen, onError, onUnreadChange });
  const { items, unreadItems, busy, loaded } = inbox;

  const showInvitations = filter === "invitations";
  const [invitationCount, setInvitationCount] = useState(0);
  const updateInvitationCount = useCallback((count: number) => {
    setInvitationCount(count);
    onInvitationPendingChange(count > 0);
  }, [onInvitationPendingChange]);

  // The invitations tab registers its own refresh.
  useEffect(() => {
    if (showInvitations) return;
    onRegisterRefresh?.(inbox.refresh);
    return () => onRegisterRefresh?.(null);
  });

  const visibleItems = filter === "unread" ? unreadItems : items;
  const status = loaded
    ? uiCopy("{0} thông báo chưa đọc", unreadItems.length)
    : busy ? uiCopy("Đang tải thông báo…") : uiCopy("Chưa tải được thông báo");

  return (
    <>
      <View accessibilityRole="tablist" accessibilityLabel={uiCopy("Lọc thông báo")} style={s.tabs}>
        {([...notificationFilters, ["invitations", "Lời mời"]] as const).map(([value, label]) => (
          <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: filter === value }} onPress={() => onFilterChange(value)}
            style={[s.tab, filter === value && s.tabSelected]}>
            <Text style={[s.tabLabel, filter === value && s.tabLabelSelected]}>{uiCopy(label)}
              {value === "unread" && !!unreadItems.length ? ` ${unreadItems.length}` : value === "invitations" && !!invitationCount ? ` ${invitationCount}` : ""}</Text>
          </Pressable>
        ))}
      </View>
      <ProjectInvitations
        invitationId={invitationId}
        tabActive={showInvitations}
        onJoined={onInvitationJoined}
        onCountChange={updateInvitationCount}
        onRegisterRefresh={onRegisterRefresh}
      />
      {!showInvitations && (
        <>
          <View style={s.toolbar}>
            <Text style={s.count} accessibilityLiveRegion="polite">{status}</Text>
            {unreadItems.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={uiCopy("Đánh dấu tất cả đã đọc")}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => void inbox.markAllRead()}
                style={({ pressed }) => [s.markAction, (pressed || busy) && s.pressed]}
              >
                <Text style={s.markActionLabel}>{uiCopy("Đánh dấu đã đọc")}</Text>
              </Pressable>
            )}
            <IconButton icon="refresh-cw" label={uiCopy("Làm mới thông báo")} onPress={() => void inbox.refresh()} busy={busy} />
          </View>

          {!loaded && busy && <ActivityIndicator accessibilityLabel={uiCopy("Đang tải thông báo")} color={colors.primary} />}
          {loaded && !items.length && <EmptyState icon="bell" title={uiCopy("Chưa có thông báo")} />}
          {!!items.length && !visibleItems.length && <EmptyState icon="check-circle" title={uiCopy("Bạn đã đọc hết thông báo")} />}
          {!!visibleItems.length && (
            <View style={s.list}>
              {visibleItems.map((item, index) => {
                const firstOfDay = index === 0 || dateKey(item.createdAt) !== dateKey(visibleItems[index - 1].createdAt);
                return <View key={item._id}>
                  {firstOfDay && <Text accessibilityRole="header" style={s.dayHeader}>{formatWeekdayDate(item.createdAt, language)}</Text>}
                  <NotificationItem item={item} divided={!firstOfDay} disabled={busy} onPress={() => void inbox.open(item)} />
                </View>;
              })}
            </View>
          )}
        </>
      )}
    </>
  );
}
