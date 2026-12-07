import React, { memo } from "react";
import { Pressable, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { MainView } from "../../types/index.ts";
import Icon from "./Icon.tsx";

type BottomNavProps = {
  currentView: MainView;
  onSelect: (view: MainView) => void;
};

const navItems = [
  ["calendar", "calendar", "Lịch", "ochre"],
  ["myTasks", "check-square", "Việc của tôi", "plum"],
  ["projects", "layers", "Dự án", "leaf"],
  ["messages", "message-circle", "Tin nhắn", "clay"],
  ["account", "user", "Cá nhân", "plum"],
] as const;

function BottomNav({ currentView, onSelect }: BottomNavProps) {
  return (
    <View accessibilityRole="tablist" style={styles.bottomNav}>
      {navItems.map(([view, icon, label, tone]) => {
        const active =
          currentView === view ||
          (view === "projects" && currentView === "project");
        return (
          <Pressable
            key={view}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            onPress={() => onSelect(view)}
            style={({ pressed }) => [styles.navItem, pressed && styles.pressed]}
          >
            <View
              style={[styles.navIconWrap, active && { backgroundColor: tones[tone].paper }]}
            >
              <Icon name={icon} size={19} color={active ? tones[tone].ink : colors.textSoft} />
            </View>
            <Text style={[styles.navText, active && styles.navActive, active && { color: tones[tone].ink }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default memo(BottomNav);
