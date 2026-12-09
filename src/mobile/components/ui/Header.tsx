import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";
import NotificationBell from "./NotificationBell.tsx";

type HeaderProps = {
  title: string;
  hasUnreadNotifications: boolean;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenAssistant?: () => void;
  onBack?: () => void;
};

function Header({
  title,
  hasUnreadNotifications,
  onOpenNotifications,
  onOpenSettings,
  onOpenAssistant,
  onBack,
}: HeaderProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon="arrow-left" label={uiCopy("Quay lại")} onPress={onBack} dark />
        : <View style={styles.headerMark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="sunrise" size={19} color={colors.workspace} />
        </View>}
      <Text accessibilityRole="header" style={styles.headerTitle}>{title}</Text>
      {onOpenAssistant && <IconButton icon="message-circle" label={t("Trợ lý DayMate", "DayMate Assistant")} onPress={onOpenAssistant} dark />}
      {onOpenSettings && <IconButton icon="settings" label={uiCopy("Cài đặt thông báo")} onPress={onOpenSettings} dark />}
      {onOpenNotifications && <NotificationBell dark unread={hasUnreadNotifications} onPress={onOpenNotifications} />}
    </View>
  );
}

export default memo(Header);
