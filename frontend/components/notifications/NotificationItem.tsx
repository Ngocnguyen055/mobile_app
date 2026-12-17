import { Pressable, Text, View } from "react-native";

import {
  isUnread,
  notificationDisplayTitle,
  notificationProjectContext,
  notificationTaskStatus,
  notificationVisual,
  type NotificationTone,
} from "../../domain/notifications.ts";
import { uiSystemCopy, useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/notifications.ts";
import { colors } from "../../styles/theme.ts";
import type { InboxNotification } from "../../types/api.ts";
import { formatViTime } from "../../utils/calendar.ts";
import { taskStatusLabels } from "../../domain/projectPolicy.ts";
import Icon from "../ui/Icon.tsx";

const iconColor = (tone: NotificationTone) =>
  tone === "deadline" ? colors.warning : tone === "member" ? colors.success : colors.primaryDark;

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
  const context = [project.parentName, item.project?.name || uiCopy("Không còn truy cập được")].filter(Boolean).join(" / ");
  const status = taskStatus ? uiCopy(taskStatusLabels[taskStatus]) : "";
  const metadata = [context, status && (item.taskStatus ? status : uiCopy("Hiện tại · ") + status)].filter(Boolean).join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[unread ? uiCopy("Chưa đọc") : "", title, metadata, formatViTime(item.createdAt)].filter(Boolean).join(". ")}
      style={({ pressed }) => [s.card, divided && s.divider, unread && s.unread, pressed && s.pressed]}
      disabled={disabled}
      onPress={onPress}
    >
      <View style={s.itemIcon}>
        <Icon name={visual.icon} size={19} color={iconColor(visual.tone)} />
      </View>
      <View style={s.notificationContent}>
        <View style={s.notificationTitle}>
          <Text style={[s.strong, !unread && s.readTitle]}>{title}</Text>
          {unread && <View style={s.unreadDot} />}
          <Text style={s.time}>{formatViTime(item.createdAt)}</Text>
        </View>
        {!!item.body && <Text style={s.text}>{uiSystemCopy(item.body)}</Text>}
        <Text style={s.meta}>{metadata}</Text>
      </View>
    </Pressable>
  );
}
