import { memo, type PropsWithChildren } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLanguage } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import type { MainView } from "../../types/index.ts";
import Icon from "./Icon.tsx";

type BottomNavProps = {
  currentView: MainView;
  onSelect: (view: MainView) => void;
  side?: boolean;
  unreadMessages?: boolean;
};

// Four app-level destinations. Account lives behind the avatar in the app bar;
// the wide side rail keeps it as a fifth row because it has the room.
const navItems = [
  ["calendar", "calendar", "Lịch", "Calendar"],
  ["myTasks", "check-circle", "Việc của tôi", "My tasks"],
  ["projects", "folder", "Dự án", "Projects"],
  ["messages", "message-square", "Tin nhắn", "Messages"],
] as const;
const sideOnlyItems = [["account", "user", "Cá nhân", "Account"]] as const;

function BottomNav({ currentView, onSelect, side = false, unreadMessages }: BottomNavProps) {
  const { t } = useLanguage();
  return (
    <View accessibilityRole="tablist" style={side ? styles.sideNav : styles.bottomNav}>
      {side && <View style={styles.sideNavBrand}><Icon name="sunrise" color={colors.primary} /><Text style={styles.sideNavName}>DayMate</Text></View>}
      {[...navItems, ...(side ? sideOnlyItems : [])].map(([view, icon, label, englishLabel]) => {
        const active =
          currentView === view ||
          (view === "projects" && currentView === "project");
        const unread = view === "messages" && unreadMessages;
        return (
          <Pressable
            key={view}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(label, englishLabel) + (unread ? t(", có tin nhắn chưa xem", ", unread messages") : "")}
            onPress={() => onSelect(view)}
            style={({ pressed }) => [styles.navItem, side && styles.sideNavItem, side && active && styles.sideNavActive, pressed && styles.pressed]}
          >
            <View style={[styles.navIconWrap, !side && active && styles.navIconSelected]}>
              <Icon name={icon} size={22} color={active ? colors.primary : colors.textSoft} />
              {unread && <View style={[styles.chatUnreadDot, { position: "absolute", top: 2, right: side ? 2 : 13 }]} />}
            </View>
            <Text style={[styles.navText, side && styles.sideNavText, active && styles.navActive, active && { color: colors.primary }]}>
              {t(label, englishLabel)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const GlobalNavigation = memo(BottomNav);

export function WorkspaceFrame({ children, currentView, onSelect, isLargeScreen, hideBottomNav, unreadMessages }: PropsWithChildren<{
  currentView: MainView; onSelect: (view: MainView) => void; isLargeScreen: boolean; hideBottomNav?: boolean; unreadMessages?: boolean;
}>) {
  return <SafeAreaView style={styles.page}>
    <View style={[styles.appShell, isLargeScreen && styles.wideShell]}>
      {isLargeScreen && <GlobalNavigation currentView={currentView} onSelect={onSelect} unreadMessages={unreadMessages} side />}
      <View style={styles.appMain}>
        {children}
        {!isLargeScreen && !hideBottomNav && <GlobalNavigation currentView={currentView} onSelect={onSelect} unreadMessages={unreadMessages} />}
      </View>
    </View>
  </SafeAreaView>;
}
