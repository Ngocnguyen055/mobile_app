import React, { memo } from "react";
import { Pressable, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

type HeaderProps = {
  title: string;
  hasUnreadNotifications: boolean;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onBack?: () => void;
};

function Header({
  title,
  hasUnreadNotifications,
  onOpenNotifications,
  onOpenSettings,
  onBack,
}: HeaderProps) {
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon="arrow-left" label="Quay lại" onPress={onBack} dark />
        : <View style={styles.headerMark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="sunrise" size={19} color={colors.workspace} />
        </View>}
      <Text accessibilityRole="header" style={styles.headerTitle}>{title}</Text>
      {onOpenSettings && <IconButton icon="settings" label="Cài đặt thông báo" onPress={onOpenSettings} dark />}
      {onOpenNotifications && <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          hasUnreadNotifications
            ? "Mở thông báo, có thông báo chưa đọc"
            : "Mở thông báo"
        }
        onPress={onOpenNotifications}
        style={({ pressed }) => [
          styles.notificationBell,
          pressed && styles.pressed,
        ]}
      >
        <Icon name="bell" color={colors.onWorkspace} />
        {hasUnreadNotifications && (
          <View style={styles.notificationUnreadDot} />
        )}
      </Pressable>}
    </View>
  );
}

export default memo(Header);
