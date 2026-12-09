import { Pressable, View } from "react-native";
import { useLanguage } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";

export default function NotificationBell({ unread, onPress, dark = false }: {
  unread: boolean;
  onPress: () => void;
  dark?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? t("Mở thông báo, có thông báo chưa đọc", "Open inbox, unread notifications") : t("Mở thông báo", "Open inbox")}
      onPress={onPress}
      style={({ pressed }) => [styles.notificationBell, !dark && { backgroundColor: colors.surfaceMuted }, pressed && styles.pressed]}>
      <Icon name="bell" color={dark ? colors.onWorkspace : colors.text} />
      {unread && <View style={styles.notificationUnreadDot} />}
    </Pressable>
  );
}
