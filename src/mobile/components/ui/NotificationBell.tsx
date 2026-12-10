import { Pressable, View } from "react-native";
import { useLanguage } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";

export default function NotificationBell({ unread, onPress, dark = false, compact = false }: {
  unread: boolean;
  onPress: () => void;
  dark?: boolean;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? t("Mở thông báo, có thông báo chưa đọc", "Open inbox, unread notifications") : t("Mở thông báo", "Open inbox")}
      onPress={onPress}
      hitSlop={compact ? 4 : undefined}
      style={({ pressed }) => [styles.notificationBell, compact && { width: 40, height: 40, borderRadius: 10 }, !dark && { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted }, pressed && styles.pressed]}>
      <Icon name="bell" color={dark ? colors.onWorkspace : colors.primaryDark} />
      {unread && <View style={[styles.notificationUnreadDot, compact && { top: 7, right: 8 }, !dark && { backgroundColor: colors.danger, borderColor: colors.surfaceMuted }]} />}
    </Pressable>
  );
}
