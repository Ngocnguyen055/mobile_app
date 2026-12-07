import React, { memo } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { Project } from "../../services/api.ts";
import { roleLabels } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import { colors } from "../../styles/theme.ts";
import { projectTabLabels, type ProjectTab } from "../../types/index.ts";
import Button from "./Button.tsx";
import Icon, { type IconName } from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

const tabIcons: Record<ProjectTab, IconName> = {
  overview: "grid", children: "layers", tasks: "check-square", calendar: "calendar",
  progress: "bar-chart-2", chat: "hash", discussion: "message-square",
  resources: "briefcase", members: "users", management: "settings",
};

type ProjectToolbarProps = {
  project: Project;
  tab: ProjectTab;
  drawerVisible: boolean;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
  backLabel: string;
  onBack: () => void;
  onSelectTab: (tab: ProjectTab) => void;
};

function ProjectToolbar({
  project,
  tab,
  drawerVisible,
  onOpenDrawer,
  onCloseDrawer,
  backLabel,
  onBack,
  onSelectTab,
}: ProjectToolbarProps) {
  const hierarchyRoot =
    project.kind === "hierarchical" && !project.parentProject;
  const displayedTab =
    hierarchyRoot && (tab === "tasks" || tab === "progress")
      ? "overview"
      : tab;
  const primaryTabs: ProjectTab[] = ["overview", hierarchyRoot ? "children" : "tasks", "calendar", "chat"];
  const extraTabs: ProjectTab[] = hierarchyRoot
    ? ["discussion", "members", "resources", "management"]
    : ["progress", "discussion", "members", "resources", "management"];
  return (
    <View style={w.toolbar}>
      <View style={w.toolbarIdentity}>
        <IconButton icon="arrow-left" label={backLabel} onPress={onBack} dark />
        <View style={styles.contactText}>
          <Text accessibilityRole="header" style={w.projectName} numberOfLines={2}>{project.name}</Text>
          <Text style={w.projectScope} numberOfLines={1}>
            {roleLabels[project.myRole]}
            {project.parentProject && project.myRole === "DIRECTOR" && project.manager === project.owner ? " · Kiêm nhiệm" : ""}
            {!primaryTabs.includes(displayedTab) ? ` · ${projectTabLabels[displayedTab]}` : ""}
            {project.archived ? " · Đã lưu trữ" : ""}
          </Text>
        </View>
        <IconButton icon="more-horizontal" label="Các mục khác của dự án" onPress={onOpenDrawer} dark />
      </View>
      <View accessibilityRole="tablist" style={w.toolbarTabs}>
        {primaryTabs.map((item) => (
          <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === displayedTab }}
            style={({ pressed }) => [w.toolbarTab, item === displayedTab && w.activeToolbarTab, pressed && styles.pressed]} onPress={() => onSelectTab(item)}>
            <Icon name={tabIcons[item]} size={16} color={item === displayedTab ? colors.primaryDark : colors.textSoft} />
            <Text style={[w.toolbarTabText, item === displayedTab && w.activeToolbarText]}>
              {projectTabLabels[item]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Modal
        transparent
        animationType="fade"
        visible={drawerVisible}
        onRequestClose={onCloseDrawer}
      >
        <View style={styles.drawerOverlay}>
          <SafeAreaView edges={["bottom"]} style={styles.drawer}>
            <Text accessibilityRole="header" style={styles.drawerTitle}>{project.name}</Text>
            <Text style={styles.drawerSubtitle}>{roleLabels[project.myRole]}</Text>
            <ScrollView contentContainerStyle={styles.drawerItems}>
              {extraTabs.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: displayedTab === item }}
                  style={({ pressed }) => [
                    styles.drawerItem,
                    displayedTab === item && styles.drawerItemActive,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => onSelectTab(item)}
                >
                  <Icon name={tabIcons[item]} size={18} color={displayedTab === item ? colors.highlight : colors.onWorkspaceMuted} />
                  <Text style={styles.drawerItemText}>
                    {projectTabLabels[item]}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button label="Đóng" onPress={onCloseDrawer} secondary />
          </SafeAreaView>
          <Pressable
            accessibilityLabel="Đóng menu dự án"
            style={styles.drawerShade}
            onPress={onCloseDrawer}
          />
        </View>
      </Modal>
    </View>
  );
}

export default memo(ProjectToolbar);
