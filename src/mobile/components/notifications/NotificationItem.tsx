import { Pressable, Text, View } from "react-native";

import {
  isUnread,
  notificationDisplayTitle,
  notificationProjectContext,
  notificationTaskStatus,
  notificationVisual,
  type NotificationTone,
  type ProjectContextTone,
} from "../../domain/notifications.ts";
import { uiSystemCopy, useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/notifications.ts";
import { colors } from "../../styles/theme.ts";
import type { InboxNotification } from "../../types/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import TaskStatusBadge from "../tasks/TaskStatusBadge.tsx";
import Icon from "../ui/Icon.tsx";

const iconStyle: Record<NotificationTone, object> = {
  member: s.itemIconMember,
  task: s.itemIconTask,
  deadline: s.itemIconDeadline,
  discussion: s.itemIconDiscussion,
  project: s.itemIconProject,
  default: s.itemIconDefault,
};

const iconColor = (tone: NotificationTone) =>
  tone === "deadline" ? colors.warning : tone === "member" ? colors.success : colors.primaryDark;

const projectBadgeStyle: Record<ProjectContextTone, object> = {
  parent: s.projectTypeParent,
  child: s.projectTypeChild,
  independent: s.projectTypeIndependent,
  default: s.projectTypeDefault,
};

const projectBadgeTextStyle: Record<ProjectContextTone, object> = {
  parent: s.projectTypeParentText,
  child: s.projectTypeChildText,
  independent: s.projectTypeIndependentText,
  default: s.projectTypeDefaultText,
};

/** One row of the notification inbox. */
export default function NotificationItem({ item, divided, disabled, onPress }: {
  item: InboxNotification;
  /** Draws a divider above every row except the first. */
  divided: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const uiCopy = useUiCopy();
  const unread = isUnread(item);
  const visual = notificationVisual(item.type);
  const project = notificationProjectContext(item.project);
  const title = notificationDisplayTitle(item, project);
  const taskStatus = notificationTaskStatus(item);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(unread ? uiCopy("Chưa đọc. ") : "") + title}
      style={({ pressed }) => [s.card, divided && s.divider, unread && s.unread, pressed && s.pressed]}
      disabled={disabled}
      onPress={onPress}
    >
      <View style={[s.itemIcon, iconStyle[visual.tone]]}>
        <Icon name={visual.icon} size={19} color={iconColor(visual.tone)} />
      </View>
      <View style={s.notificationContent}>
        <View style={s.notificationTitle}>
          <Text style={[s.strong, !unread && s.readTitle]}>{title}</Text>
          {unread && <View style={s.unreadDot} />}
        </View>
        {!!item.body && <Text style={s.text}>{uiSystemCopy(item.body)}</Text>}
        {taskStatus && (
          <View style={s.taskStatusRow}>
            <TaskStatusBadge status={taskStatus} showCurrentLabel={!item.taskStatus} />
          </View>
        )}
        <View style={s.projectMetaRow}>
          <View style={[s.projectTypeBadge, projectBadgeStyle[project.tone]]}>
            <Text style={[s.projectTypeText, projectBadgeTextStyle[project.tone]]}>{project.label}</Text>
          </View>
          <Text style={[s.meta, s.projectMetaText]}>
            {item.project?.name || uiCopy("Không còn truy cập được")}
            {project.parentName ? uiCopy(" · Thuộc {0}", project.parentName) : ""}
          </Text>
        </View>
        <Text style={s.meta}>{formatViDateTime(item.createdAt)}</Text>
      </View>
    </Pressable>
  );
}
