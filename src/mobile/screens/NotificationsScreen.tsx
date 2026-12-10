import { uiCopy, uiSystemCopy, useUiCopy } from "../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, Text, View } from "react-native";
import ProjectInvitations from "../components/projects/ProjectInvitations.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon, { type IconName } from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import SegmentedControl from "../components/ui/SegmentedControl.tsx";
import { colors } from "../styles/theme.ts";
import TaskStatusBadge from "../components/tasks/TaskStatusBadge.tsx";
import { getNotifications, readAllNotifications, readNotification } from "../services/api.ts";
import { styles as s } from "../styles/notifications.ts";
import type { InboxNotification } from "../types/api.ts";
import { formatViDateTime } from "../utils/calendar.ts";

type NotificationTone =
  | "member"
  | "task"
  | "deadline"
  | "discussion"
  | "project"
  | "default";

function notificationVisual(type: string): {
  icon: IconName;
  tone: NotificationTone;
} {
  if (type === "project_member_left") return { icon: "user-minus", tone: "member" };
  if (type === "project_member_added") return { icon: "user-plus", tone: "member" };
  if (type === "manager_appointed") return { icon: "star", tone: "member" };
  if (type === "task_deadline" || type === "project_deadline") return { icon: "clock", tone: "deadline" };
  if (type === "task_dependency_completed") return { icon: "check-circle", tone: "task" };
  if (type === "task_updated") return { icon: "edit-3", tone: "task" };
  if (type === "task_assigned") return { icon: "check-square", tone: "task" };
  if (type === "task_rescheduled") return { icon: "calendar", tone: "task" };
  if (type.includes("discussion") || type.includes("comment"))
    return { icon: "message-square", tone: "discussion" };
  if (type.startsWith("project_")) return { icon: "folder", tone: "project" };
  return { icon: "bell", tone: "default" };
}

const notificationIconStyle = {
  member: s.itemIconMember,
  task: s.itemIconTask,
  deadline: s.itemIconDeadline,
  discussion: s.itemIconDiscussion,
  project: s.itemIconProject,
  default: s.itemIconDefault,
};

type ProjectContextTone = "parent" | "child" | "independent" | "default";

function notificationProjectContext(
  project: InboxNotification["project"],
): { label: string; tone: ProjectContextTone; parentName: string } {
  if (!project)
    return { label: uiCopy("Dự án"), tone: "default", parentName: "" };
  if (project.parentProject) {
    const parentName =
      typeof project.parentProject === "object"
        ? project.parentProject.name
        : "";
    return { label: uiCopy("Dự án con"), tone: "child", parentName };
  }
  if (project.kind === "hierarchical")
    return { label: uiCopy("Dự án tổng"), tone: "parent", parentName: "" };
  if (project.kind === "independent")
    return { label: uiCopy("Dự án"), tone: "independent", parentName: "" };
  return { label: uiCopy("Dự án"), tone: "default", parentName: "" };
}

function notificationDisplayTitle(
  item: InboxNotification,
  context: ReturnType<typeof notificationProjectContext>,
) {
  if (item.type !== "project_member_added" || !item.project)
    return uiSystemCopy(item.title);
  return uiCopy("Bạn được thêm vào {0} {1}", context.label.toLocaleLowerCase("vi"), item.project.name);
}

const projectContextStyle = {
  parent: s.projectTypeParent,
  child: s.projectTypeChild,
  independent: s.projectTypeIndependent,
  default: s.projectTypeDefault,
};
const projectContextTextStyle = {
  parent: s.projectTypeParentText,
  child: s.projectTypeChildText,
  independent: s.projectTypeIndependentText,
  default: s.projectTypeDefaultText,
};

const notificationFilters = [["all", "Tất cả"], ["unread", "Chưa đọc"]] as const;
export type NotificationFilter = (typeof notificationFilters)[number][0];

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
  const [hasPendingInvites, setHasPendingInvites] = useState(false);
  const updatePendingInvitations = useCallback((pending: boolean) => {
    setHasPendingInvites(pending);
    onInvitationPendingChange(pending);
  }, [onInvitationPendingChange]);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const request = useRef(0);
  const mutating = useRef(false);
  const update = (nextItems: InboxNotification[]) => {
    setItems(nextItems);
    onUnreadChange(nextItems.some((item) => !item.readAt));
  };
  const load = async () => {
    const sequence = ++request.current;
    const next = await getNotifications();
    if (sequence !== request.current) return;
    update(next);
    setLoaded(true);
  };
  const markRead = async (item: InboxNotification) => {
    if (!item.readAt) {
      await readNotification(item._id);
      update(items.map((row) => row._id === item._id ? { ...row, readAt: new Date().toISOString() } : row));
    }
    if (item.project) await onOpen(item);
  };
  const markAllRead = async () => {
    await readAllNotifications();
    const readAt = new Date().toISOString();
    update(items.map((item) => item.readAt ? item : { ...item, readAt }));
  };
  const run = async (action: () => Promise<unknown>) => {
    if (busy || mutating.current) return;
    mutating.current = true;
    request.current++;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    void load().catch((error: unknown) => {
      onError(error instanceof Error ? error.message : String(error));
    }).finally(() => setBusy(false));
    const timer = setInterval(() => {
      if (!mutating.current && AppState.currentState === "active") void load().catch(() => {});
    }, 15_000);
    return () => { request.current++; clearInterval(timer); };
  }, []);
  // Same action as the refresh button; re-registered each render so it sees current state.
  useEffect(() => {
    onRegisterRefresh?.(() => run(load));
    return () => onRegisterRefresh?.(null);
  });
  const unreadItems = items.filter((item) => !item.readAt);
  const visibleItems = filter === "unread" ? unreadItems : items;
  return (
    <>
      <ProjectInvitations initiallyExpanded invitationId={invitationId} onJoined={onInvitationJoined} onPendingChange={updatePendingInvitations} />
      <SegmentedControl label={uiCopy("Lọc thông báo")} options={notificationFilters} value={filter} onChange={onFilterChange} />
      <View style={s.toolbar}>
        <Text style={s.count} accessibilityLiveRegion="polite">
          {loaded ? uiCopy("{0} thông báo chưa đọc", unreadItems.length) : busy ? uiCopy("Đang tải thông báo…") : uiCopy("Chưa tải được thông báo")}
        </Text>
        {unreadItems.length > 0 && <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiCopy("Đánh dấu tất cả đã đọc")}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void run(markAllRead)}
          style={({ pressed }) => [s.markAction, (pressed || busy) && s.pressed]}
        >
          <Text style={s.markActionLabel}>{uiCopy("Đánh dấu đã đọc")}</Text>
        </Pressable>}
        <IconButton icon="refresh-cw" label={uiCopy("Làm mới thông báo")} onPress={() => void run(load)} busy={busy} />
      </View>
      {!loaded && busy && <ActivityIndicator accessibilityLabel={uiCopy("Đang tải thông báo")} color={colors.primary} />}
      {loaded && !items.length && !hasPendingInvites && <EmptyState icon="bell" title={uiCopy("Chưa có thông báo")} />}
      {!!items.length && !visibleItems.length && <EmptyState icon="check-circle" title={uiCopy("Bạn đã đọc hết thông báo")} />}
      {!!visibleItems.length && <View style={s.list}>{visibleItems.map((item, index) => {
        const visual = notificationVisual(item.type);
        const projectContext = notificationProjectContext(item.project);
        const taskStatus = item.type === "task_updated"
          ? item.taskStatus ?? item.currentTaskStatus
          : undefined;
        return (
          <Pressable
            accessibilityRole="button"
            key={item._id}
            accessibilityLabel={(item.readAt ? "" : uiCopy("Chưa đọc. ")) + notificationDisplayTitle(item, projectContext)}
            style={({ pressed }) => [s.card, index > 0 && s.divider, !item.readAt && s.unread, pressed && s.pressed]}
            disabled={busy}
            onPress={() => void run(() => markRead(item))}
          >
            <View style={[s.itemIcon, notificationIconStyle[visual.tone]]}>
              <Icon name={visual.icon} size={19} color={visual.tone === "deadline" ? colors.warning : visual.tone === "member" ? colors.success : colors.primaryDark} />
            </View>
            <View style={s.notificationContent}>
              <View style={s.notificationTitle}>
                <Text style={[s.strong, !!item.readAt && s.readTitle]}>
                  {notificationDisplayTitle(item, projectContext)}
                </Text>
                {!item.readAt && <View style={s.unreadDot} />}
              </View>
              {!!item.body && <Text style={s.text}>{uiSystemCopy(item.body)}</Text>}
              {taskStatus && (
                <View style={s.taskStatusRow}>
                  <TaskStatusBadge
                    status={taskStatus}
                    showCurrentLabel={!item.taskStatus}
                  />
                </View>
              )}
              <View style={s.projectMetaRow}>
                <View
                  style={[
                    s.projectTypeBadge,
                    projectContextStyle[projectContext.tone],
                  ]}
                >
                  <Text
                    style={[
                      s.projectTypeText,
                      projectContextTextStyle[projectContext.tone],
                    ]}
                  >
                    {projectContext.label}
                  </Text>
                </View>
                <Text style={[s.meta, s.projectMetaText]}>
                  {item.project?.name || uiCopy("Không còn truy cập được")}
                  {projectContext.parentName
                    ? uiCopy(" · Thuộc {0}", projectContext.parentName)
                    : ""}
                </Text>
              </View>
              <Text style={s.meta}>{formatViDateTime(item.createdAt)}</Text>
            </View>
          </Pressable>
        );
      })}</View>}
    </>
  );
}
