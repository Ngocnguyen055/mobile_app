import { memo, type PropsWithChildren } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLanguage } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { MainView } from "../../types/index.ts";
import Icon from "./Icon.tsx";

type BottomNavProps = {
  currentView: MainView;
  onSelect: (view: MainView) => void;
  side?: boolean;
};

const navItems = [
  ["calendar", "calendar", "Lịch", "Calendar", "ochre"],
  ["myTasks", "check-square", "Việc của tôi", "My tasks", "plum"],
  ["projects", "layers", "Dự án", "Projects", "leaf"],
  ["messages", "message-circle", "Tin nhắn", "Messages", "clay"],
  ["account", "user", "Cá nhân", "Account", "plum"],
] as const;

function BottomNav({ currentView, onSelect, side = false }: BottomNavProps) {
  const { t } = useLanguage();
  return (
    <View accessibilityRole="tablist" style={side ? styles.sideNav : styles.bottomNav}>
      {side && <View style={styles.sideNavBrand}><Icon name="calendar" color={colors.primaryDark} /><Text style={styles.sideNavName}>DayMate</Text></View>}
      {navItems.map(([view, icon, label, englishLabel, tone]) => {
        const active =
          currentView === view ||
          (view === "projects" && currentView === "project");
        return (
          <Pressable
            key={view}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(label, englishLabel)}
            onPress={() => onSelect(view)}
            style={({ pressed }) => [styles.navItem, side && styles.sideNavItem, side && active && styles.sideNavActive, pressed && styles.pressed]}
          >
            <View
              style={[styles.navIconWrap, active && { backgroundColor: tones[tone].paper }]}
            >
              <Icon name={icon} size={19} color={active ? tones[tone].ink : colors.textSoft} />
            </View>
            <Text style={[styles.navText, side && styles.sideNavText, active && styles.navActive, active && { color: tones[tone].ink }]}>
              {t(label, englishLabel)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const GlobalNavigation = memo(BottomNav);

export function WorkspaceFrame({ children, currentView, onSelect, isLargeScreen }: PropsWithChildren<{
  currentView: MainView; onSelect: (view: MainView) => void; isLargeScreen: boolean;
}>) {
  return <SafeAreaView style={styles.page}>
    <View style={[styles.appShell, isLargeScreen && styles.wideShell]}>
      {isLargeScreen && <GlobalNavigation currentView={currentView} onSelect={onSelect} side />}
      <View style={styles.appMain}>
        {children}
        {!isLargeScreen && <GlobalNavigation currentView={currentView} onSelect={onSelect} />}
      </View>
    </View>
  </SafeAreaView>;
}
