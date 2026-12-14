import { useLanguage, useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";
import NotificationBell from "./NotificationBell.tsx";

type HeaderProps = {
  title: string;
  hasUnreadNotifications: boolean;
  /** Name of the signed-in user; renders the avatar that opens the account. */
  userName?: string;
  onOpenAccount?: () => void;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenAssistant?: () => void;
  onBack?: () => void;
};

/** DayMate's single brand mark, reused by every app bar and the workspace drawer. */
export function BrandMark({ color = colors.primary, size = 24 }: { color?: string; size?: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Icon name="sunrise" size={size} color={color} />
  </View>;
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initial = name.trim().charAt(0).toLocaleUpperCase() || "?";
  return <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    <Text style={[s.avatarText, { fontSize: size * 0.44 }]}>{initial}</Text>
  </View>;
}

function Header({
  title,
  hasUnreadNotifications,
  userName,
  onOpenAccount,
  onOpenNotifications,
  onOpenSettings,
  onOpenAssistant,
  onBack,
}: HeaderProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon="arrow-left" label={uiCopy("Quay lại")} onPress={onBack} />
        : <View style={s.brand}><BrandMark /></View>}
      <Text accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>{title}</Text>
      {onOpenAssistant && <IconButton icon="robot" label={t("Trợ lý DayMate", "DayMate Assistant")} onPress={onOpenAssistant} />}
      {onOpenSettings && <IconButton icon="settings" label={uiCopy("Cài đặt thông báo")} onPress={onOpenSettings} />}
      {onOpenNotifications && <NotificationBell unread={hasUnreadNotifications} onPress={onOpenNotifications} />}
      {onOpenAccount && userName !== undefined && (
        <Pressable accessibilityRole="button" accessibilityLabel={t("Tài khoản của {0}", "Account of {0}").replace("{0}", userName)}
          onPress={onOpenAccount} style={({ pressed }) => [s.avatarButton, pressed && styles.pressed]}>
          <Avatar name={userName} />
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  brand: { width: 40, height: 48, alignItems: "flex-start", justifyContent: "center" },
  avatarButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  avatar: { backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primaryDark, fontWeight: "700" },
});

export default memo(Header);
