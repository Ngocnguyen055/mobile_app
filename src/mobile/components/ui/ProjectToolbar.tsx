import { createContext, useState, type ReactNode, type RefObject } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { projectRoleLabels } from "../../../shared/memberPermissions.ts";
import { isProjectGroup } from "../../../shared/projectHierarchy.ts";
import { projectChannelLabel, type ChatGroup, type StoredMessage } from "../../domain/chat.ts";
import { idOf } from "../../domain/projectPolicy.ts";
import { useLanguage } from "../../services/language.ts";
import { colors, spacing } from "../../styles/theme.ts";
import { styles as appStyles } from "../../styles/app.ts";
import type { DocumentRow, Project, Task } from "../../types/api.ts";
import { projectTabLabels, type MainView, type ProjectTab } from "../../types/index.ts";
import ChannelThread, { type OpenThread } from "../chat/ChannelThread.tsx";
import Icon, { type IconName } from "./Icon.tsx";
import IconButton from "./IconButton.tsx";
import { GlobalNavigation } from "./BottomNav.tsx";
import NotificationBell from "./NotificationBell.tsx";
import { Avatar, BrandMark } from "./Header.tsx";

export const WorkspaceThreadContext = createContext<(thread: OpenThread) => void>(() => {});
export const WorkspaceMenuContext = createContext<(() => void) | undefined>(undefined);

const navigation = {
  chat: ["message-square", "Chat"], tasks: ["check-square", "Tasks"], documents: ["folder", "Files"],
  overview: ["grid", "Overview"], children: ["git-branch", "Subprojects"], calendar: ["calendar", "Calendar"],
  progress: ["bar-chart-2", "Progress"], discussion: ["message-circle", "Discussions"],
  activity: ["activity", "Project activity"],
  resources: ["briefcase", "Resources"], members: ["users", "People & access"], management: ["settings", "Project settings"],
} as const satisfies Record<Exclude<ProjectTab, "answers">, readonly [IconName, string]>;

type NavigationTab = keyof typeof navigation;

type Props = {
  project: Project;
  projects: Project[];
  userId: string;
  userName: string;
  tab: ProjectTab;
  /** The tasks tab is showing a planning view, so "Kế hoạch" is the selected tab. */
  planView: boolean;
  onPlanChange: (plan: boolean) => void;
  groups: ChatGroup[];
  group: ChatGroup | null;
  messages: StoredMessage[];
  tasks: Task[];
  documents: DocumentRow[];
  drawerVisible: boolean;
  unread: boolean;
  onDrawerChange: (open: boolean) => void;
  onTab: (tab: ProjectTab) => void;
  onProject: (id: string) => void;
  onGroup: (group: ChatGroup) => void;
  onOpenMessages: () => void;
  onProjects: () => void;
  onBack: () => void;
  onInbox: () => void;
  onAssistant: () => void;
  onProfile: () => void;
  onGlobalView: (view: MainView) => void;
  onTask: (task: Task) => void;
  onFile: (file: DocumentRow) => void;
  contentScroll: RefObject<ScrollView | null>;
  notice: ReactNode;
  children: ReactNode;
};

function RailRow({ icon, label, active, onPress, badge, nested, light, trailing }: {
  icon: IconName; label: string; active?: boolean; onPress: () => void; badge?: number; nested?: number;
  /** Rows in the light details panel; the workspace menu itself is dark. */
  light?: boolean; trailing?: ReactNode;
}) {
  const iconColor = light ? (active ? colors.primaryDark : colors.textSoft) : active ? colors.onWorkspace : colors.onWorkspaceMuted;
  return <View style={[s.railItem, active && (light ? s.lightSelected : s.selected)]}>
    {!light && active && <View pointerEvents="none" style={s.selectionLine} />}
    {!!nested && <View pointerEvents="none" style={s.branchStem}><View style={s.branchArm} /></View>}
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
    accessibilityLabel={badge ? `${label}, ${badge}` : label} onPress={onPress}
    style={({ pressed }) => [s.railRow, { paddingLeft: 20 + (nested ?? 0) * 20 }, pressed && s.pressed]}>
    <Icon name={icon} color={iconColor} size={20} />
    <Text numberOfLines={2} style={[light ? s.lightRowLabel : s.rowLabel, active && (light ? s.lightSelectedLabel : s.selectedLabel)]}>{label}</Text>
    {!!badge && <Text style={light ? s.lightBadge : s.badge}>{badge > 99 ? "99+" : badge}</Text>}
    </Pressable>
    {trailing}
  </View>;
}

function SideSheet({ visible, right, onClose, children, title, dark }: {
  visible: boolean; right?: boolean; onClose: () => void; children: ReactNode; title: string; dark?: boolean;
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    {visible && dark && <StatusBar barStyle="light-content" />}
    <KeyboardAvoidingView style={[s.overlay, right && s.overlayRight]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <SafeAreaView edges={["top", "bottom"]} style={[s.sheet, dark && s.darkSheet]} accessibilityViewIsModal>
        {!dark && <View style={s.sheetHeading}>
          <Text accessibilityRole="header" style={s.panelTitle}>{title}</Text>
          <IconButton icon="x" label={title} onPress={onClose} />
        </View>}
        {children}
      </SafeAreaView>
      <Pressable style={s.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel={title} />
    </KeyboardAvoidingView>
  </Modal>;
}

export default function ProjectWorkspace(props: Props) {
  const { project, projects, userId, userName, tab, planView, onPlanChange, group, groups, messages, tasks, documents, drawerVisible,
    unread, onDrawerChange, onTab, onProject, onGroup, onOpenMessages, onProjects, onBack, onInbox, onAssistant, onProfile, onGlobalView, onTask, onFile, contentScroll, notice, children } = props;
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const rail = width >= 800;
  const permanentDetails = width >= 1190;
  const [thread, setThread] = useState<OpenThread | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [mobileDetails, setMobileDetails] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsedRoots, setCollapsedRoots] = useState<string[]>([]);
  const projectGroup = isProjectGroup(project);
  const activeGroup = group?.projectId === project._id ? group : null;
  const currentThread = tab === "chat" && thread?.group.id === activeGroup?.id ? thread : null;
  const channels = groups.filter((item) => item.projectId === project._id);
  // Project tree: top-level projects, with the open program's subprojects nested
  // under it. Only projects returned for this user are listed.
  const accessibleIds = new Set(projects.map((item) => item._id));
  const roots = projects.filter((item) => !item.parentProject || !accessibleIds.has(item.parentProject));
  const childrenOf = (rootId: string) => projects.filter((item) => item.parentProject === rootId);
  const parent = project.parentProject ? projects.find((item) => item._id === project.rootProject) : undefined;
  const unreadByChannel = new Map<string, number>();
  for (const row of messages) {
    if (!row.message.groupId || row.message.receiverId !== userId || row.message.recalledAt || row.status === "read" || row.message.senderId === userId) continue;
    unreadByChannel.set(row.message.groupId, (unreadByChannel.get(row.message.groupId) ?? 0) + 1);
  }
  const matches = (name: string) => name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const workTab = projectGroup ? "children" : "tasks";
  // Projects get "Kế hoạch" (planning views of the tasks tab); "Tiến độ" stays reachable from the menu.
  const mainTabs: (NavigationTab | "plan")[] = projectGroup ? ["overview", workTab, "documents", "chat"] : ["overview", workTab, "plan", "chat"];
  const moreTabs: NavigationTab[] = [
    ...(projectGroup ? [] : ["progress" as const, "documents" as const, "activity" as const]), "calendar", "discussion", "members", "resources", "management",
  ];
  const tabLabel = (item: NavigationTab) => item === "chat" ? t("Chat", "Chat")
    : item === "calendar" ? t("Lịch dự án", "Project calendar")
    : item === "members" ? t("Thành viên và quyền", "People & access")
    : item === "documents" ? t("Tệp dự án", "Files")
    : t(projectTabLabels[item], navigation[item][1]);
  const closeDrawer = () => onDrawerChange(false);
  const select = (item: ProjectTab) => { closeDrawer(); onTab(item); };
  const isActiveTab = (item: NavigationTab | "plan") => item === "plan" ? tab === "tasks" && planView
    : item === "tasks" ? tab === "tasks" && !planView : tab === item;
  const selectMain = (item: NavigationTab | "plan") => {
    if (item === "plan" || item === "tasks") { closeDrawer(); onPlanChange(item === "plan"); }
    else select(item);
  };
  const mainLabel = (item: NavigationTab | "plan") => item === "plan" ? t("Kế hoạch", "Plan") : item === "documents" ? t("Tệp", "Files") : tabLabel(item);
  const go = (action: () => void) => { closeDrawer(); action(); };
  const memberLabel = t("Thành viên", "Members");
  const openTasks = tasks.filter((task) => task.status !== "done").sort((a, b) =>
    (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity)).slice(0, 3);
  const localeRole = projectRoleLabels[project.myRole]?.[language];
  const detailLabel = t("Chi tiết dự án", "Project details");

  const projectRows = roots.flatMap((root) => {
    const kids = childrenOf(root._id);
    const isOpenRoot = root._id === project.rootProject || kids.some((item) => item._id === project._id);
    const expanded = kids.length > 0 && (isOpenRoot ? !collapsedRoots.includes(root._id) : collapsedRoots.includes(`open:${root._id}`));
    const toggle = () => setCollapsedRoots((current) => {
      const key = isOpenRoot ? root._id : `open:${root._id}`;
      return current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
    });
    const visibleKids = kids.filter((item) => matches(item.name));
    if (!matches(root.name) && !visibleKids.length) return [];
    return [
      <RailRow key={root._id} icon={isProjectGroup(root) ? "layers" : "folder"} label={root.name} active={root._id === project._id}
        onPress={() => go(() => onProject(root._id))}
        trailing={kids.length ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? t("Thu gọn {0}", "Collapse {0}").replace("{0}", root.name) : t("Mở rộng {0}", "Expand {0}").replace("{0}", root.name)}
          onPress={toggle} style={s.treeToggle}>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.onWorkspaceMuted} />
        </Pressable> : undefined} />,
      ...(expanded || query ? visibleKids : []).map((item) => <RailRow key={item._id} nested={1} icon="folder" label={item.name}
        active={item._id === project._id} onPress={() => go(() => onProject(item._id))} />),
    ];
  });

  const sidebar = <View style={s.sidebarInner}>
    <ScrollView style={s.sidebarScroll} contentContainerStyle={s.railContent} keyboardShouldPersistTaps="handled">
    <View style={s.brand}>
      <BrandMark color={colors.taskBar} size={26} />
      <Text style={s.brandName}>DayMate</Text>
      <IconButton dark compact icon={searchOpen ? "x" : "search"} label={searchOpen ? t("Đóng tìm kiếm", "Close search") : t("Tìm kênh hoặc dự án", "Find a channel or project")}
        onPress={() => { if (searchOpen) setQuery(""); setSearchOpen(!searchOpen); }} />
    </View>
    {searchOpen && <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={t("Tìm kênh hoặc dự án", "Find a channel or project")}
      placeholderTextColor={colors.onWorkspaceMuted} style={s.search} accessibilityLabel={t("Tìm trong menu dự án", "Search the project menu")} />}
      <View style={s.sectionRow}>
        <Text accessibilityRole="header" style={s.section}>{t("Dự án", "Projects")}</Text>
        <IconButton dark compact icon="grid" label={t("Tất cả dự án", "All projects")} onPress={() => go(onProjects)} />
      </View>
      {projectRows}
      <View style={s.divider} />
      <Text accessibilityRole="header" style={[s.section, s.sectionSpaced]}>{t("Kênh trò chuyện", "Channels")}</Text>
      {channels.filter((item) => matches(projectChannelLabel(item, language))).map((item) => <RailRow key={item.id}
        icon={item.members.includes(userId) ? "hash" : "lock"} label={projectChannelLabel(item, language)} badge={unreadByChannel.get(item.id)}
        active={tab === "chat" && item.id === activeGroup?.id} onPress={() => go(() => onGroup(item))} />)}
      {!channels.length && <Text style={s.emptyDark}>{t("Chưa có kênh", "No channels yet")}</Text>}
      <View style={s.divider} />
      {moreTabs.map((item) => <RailRow key={item} icon={navigation[item][0]} label={tabLabel(item)} active={tab === item} onPress={() => select(item)} />)}
      {(rail || tab === "chat" ? mainTabs.filter((item) => item !== "chat") : []).map((item) => <RailRow key={item} icon={item === "plan" ? "trending-up" : navigation[item][0]} label={mainLabel(item)} active={isActiveTab(item)} onPress={() => selectMain(item)} />)}
      {!permanentDetails && <RailRow icon="info" label={detailLabel} onPress={() => { closeDrawer(); setMobileDetails(true); }} />}
      <RailRow icon="robot" label={t("Trợ lý dự án", "Project assistant")} onPress={() => go(onAssistant)} />
      {tab === "chat" && <RailRow icon="bell" label={unread ? t("Thông báo chưa đọc", "Unread notifications") : t("Thông báo", "Notifications")} onPress={() => go(onInbox)} />}
      <RailRow icon="message-circle" label={t("Mở tin nhắn", "Open messages")} onPress={() => go(onOpenMessages)} />
    </ScrollView>
    <View style={s.profile}>
      <Avatar name={userName} size={36} />
      <Text numberOfLines={1} style={s.profileName}>{userName}</Text>
      <IconButton dark compact icon="settings" label={t("Cài đặt cá nhân", "Account settings")} onPress={() => go(onProfile)} />
    </View>
  </View>;
  const details = <ScrollView style={s.flex} contentContainerStyle={s.details} keyboardShouldPersistTaps="handled">
    {!!project.description && <Text style={s.secondary}>{project.description}</Text>}
    <Text style={s.lightSection}>{t("Công việc sắp tới", "Upcoming work")}</Text>
    {openTasks.map((task) => <RailRow light key={task._id} icon="check-circle" label={task.title} onPress={() => { setMobileDetails(false); onTask(task); }} />)}
    {!openTasks.length && <Text style={s.secondary}>{t("Chưa có việc đang mở", "No open tasks")}</Text>}
    <Text style={s.lightSection}>{t("Tệp trong dự án", "Project files")} · {documents.length}</Text>
    {documents.slice(0, 4).map((file) => <RailRow light key={file._id} icon="file" label={file.name} onPress={() => { setMobileDetails(false); onFile(file); }} />)}
    <RailRow light icon="folder" label={tabLabel("documents")} onPress={() => { setMobileDetails(false); select("documents"); }} />
    <Text style={s.lightSection}>{memberLabel} · {project.members.length}</Text>
    {project.members.slice(0, 5).map((person) => typeof person !== "string" && <View key={idOf(person)} style={s.person}>
      <Avatar name={person.name} size={28} />
      <Text numberOfLines={1} style={s.lightRowLabel}>{person.name}</Text>
    </View>)}
    <RailRow light icon="users" label={tabLabel("members")} onPress={() => { setMobileDetails(false); select("members"); }} />
  </ScrollView>;
  const openThread = (opened: OpenThread) => {
    setThread(opened);
    if (permanentDetails) setDetailsOpen(true);
    else setMobileDetails(true);
  };
  const detailContent = currentThread
    ? <ChannelThread key={`${currentThread.message.senderId}:${currentThread.message.messageId}`}
        thread={currentThread} readOnly={project.archived || currentThread.group.archived}
        onClose={() => { setThread(null); if (!permanentDetails) setMobileDetails(false); }} />
    : details;
  // The chat tab renders its own channel header, so the channel name is shown once, there.
  const context = parent?.name ?? localeRole;

  return <SafeAreaView style={s.page}>
    <View style={s.frame}>
      {rail && <View style={s.sidebar}>{sidebar}</View>}
      <View style={s.main}>
        {tab !== "chat" && <View style={s.top}>
          <IconButton icon="arrow-left" label={t("Quay về màn trước", "Back")} onPress={onBack} />
          <View style={s.identity}>
            {!!context && <Text numberOfLines={1} style={s.context}>{context}</Text>}
            <Text accessibilityRole="header" style={s.title} numberOfLines={2}>{project.name}</Text>
          </View>
          <NotificationBell unread={unread} onPress={onInbox} />
          {!rail && <IconButton icon="menu" label={t("Mở menu dự án và kênh", "Open project and channel menu")} onPress={() => onDrawerChange(true)} />}
          {rail && <IconButton icon="sidebar" label={detailLabel} onPress={() => permanentDetails ? setDetailsOpen(!detailsOpen) : setMobileDetails(true)} />}
        </View>}
        {tab !== "chat" && <View accessibilityRole="tablist" style={s.tabs}>
          {mainTabs.map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityLabel={mainLabel(item)} accessibilityState={{ selected: isActiveTab(item) }}
            onPress={() => selectMain(item)} style={s.tab}>
            <Text style={[s.tabText, isActiveTab(item) && s.activeTabText]}>{mainLabel(item)}</Text>
            <View style={[s.tabIndicator, isActiveTab(item) && s.activeIndicator]} />
          </Pressable>)}
        </View>}
        <WorkspaceThreadContext.Provider value={openThread}>
          <WorkspaceMenuContext.Provider value={!rail ? () => onDrawerChange(true) : undefined}>
          {tab === "chat" || tab === "answers"
            ? <View style={appStyles.scroll}>{notice}{children}</View>
            : <ScrollView ref={contentScroll} key={tab} style={appStyles.scroll} contentContainerStyle={appStyles.content}
                nestedScrollEnabled keyboardShouldPersistTaps="handled" persistentScrollbar={tab === "overview"}>
                {notice}{children}
              </ScrollView>}
          </WorkspaceMenuContext.Provider>
        </WorkspaceThreadContext.Provider>
      </View>
      {permanentDetails && detailsOpen && <View style={s.detailRail}>{detailContent}</View>}
    </View>
    {rail && <GlobalNavigation currentView="project" onSelect={onGlobalView} />}
    {!rail && <SideSheet dark visible={drawerVisible} title={t("Đóng menu", "Close menu")} onClose={closeDrawer}>{sidebar}</SideSheet>}
    {!permanentDetails && <SideSheet visible={mobileDetails} title={currentThread ? t("Luồng trả lời", "Thread") : detailLabel} right onClose={() => setMobileDetails(false)}>{detailContent}</SideSheet>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  frame: { flex: 1, flexDirection: "row", backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0, minHeight: 0 },
  main: { flex: 1, minWidth: 0 },
  sidebar: { width: 280, backgroundColor: colors.workspace },
  sidebarInner: { flex: 1, minWidth: 0, minHeight: 0 },
  sidebarScroll: { position: "absolute", top: 0, right: 0, bottom: 68, left: 0 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingLeft: 20, paddingRight: 8 },
  brandName: { flex: 1, fontSize: 22, color: colors.onWorkspace, fontWeight: "700" },
  search: { minHeight: spacing.control, marginHorizontal: 16, borderRadius: 10, backgroundColor: colors.workspaceRaised, color: colors.onWorkspace, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16 },
  railContent: { paddingBottom: 12 },
  sectionRow: { flexDirection: "row", alignItems: "center", paddingRight: 8 },
  railItem: { flexDirection: "row", alignItems: "center" },
  railRow: { flex: 1, minHeight: spacing.control, paddingRight: 12, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 12 },
  treeToggle: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  selected: { backgroundColor: colors.workspaceRaised, marginLeft: 0 },
  selectionLine: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: colors.workspaceAccent },
  branchStem: { position: "absolute", left: 26, top: 0, bottom: 0, width: StyleSheet.hairlineWidth, justifyContent: "center", backgroundColor: colors.workspaceBranch },
  branchArm: { width: 9, height: StyleSheet.hairlineWidth, backgroundColor: colors.workspaceBranch },
  lightSelected: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  rowLabel: { color: colors.onWorkspace, fontSize: 16, lineHeight: 22, flex: 1 },
  selectedLabel: { fontWeight: "700" },
  lightRowLabel: { color: colors.text, fontSize: 15, lineHeight: 20, flex: 1 },
  lightSelectedLabel: { color: colors.primaryDark, fontWeight: "700" },
  badge: { minWidth: 24, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 12, overflow: "hidden", backgroundColor: colors.workspaceBadge, textAlign: "center", color: colors.onWorkspace, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  lightBadge: { minWidth: 22, textAlign: "center", color: colors.primaryDark, fontWeight: "700" },
  section: { flex: 1, color: colors.onWorkspace, fontSize: 18, lineHeight: 24, fontWeight: "700", paddingLeft: 20, marginTop: 4 },
  sectionSpaced: { flex: 0, marginBottom: 4 },
  lightSection: { color: colors.textSoft, fontSize: 13, fontWeight: "600", marginTop: 16, marginBottom: 4 },
  emptyDark: { color: colors.onWorkspaceMuted, fontSize: 14, paddingHorizontal: 20, paddingVertical: 8 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.onWorkspaceMuted, opacity: 0.4, marginHorizontal: 20, marginVertical: 12 },
  profile: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 12, alignItems: "center", minHeight: 68, paddingLeft: 20, paddingRight: 8, paddingVertical: 10,
    backgroundColor: colors.workspace, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.workspaceRaised },
  profileName: { flex: 1, color: colors.onWorkspace, fontSize: 17, fontWeight: "700" },
  top: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 0, paddingHorizontal: 4, paddingVertical: 4 },
  identity: { flex: 1, minWidth: 0, marginHorizontal: 4 },
  context: { color: colors.textSoft, fontSize: 14, lineHeight: 18 },
  title: { color: colors.text, fontWeight: "700", fontSize: 20, lineHeight: 26 },
  secondary: { color: colors.textSoft, fontSize: 14, lineHeight: 20 },
  tabs: { minHeight: 48, flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: "center", justifyContent: "flex-end", minHeight: 48 },
  tabText: { color: colors.textSoft, fontSize: 14, lineHeight: 20, fontWeight: "500", paddingHorizontal: 4, paddingBottom: 8, textAlign: "center" },
  activeTabText: { color: colors.primary, fontWeight: "700" },
  tabIndicator: { height: 3, alignSelf: "stretch", marginHorizontal: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: "transparent" },
  activeIndicator: { backgroundColor: colors.primary },
  detailRail: { width: 280, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  details: { padding: 16, gap: 2 },
  panelTitle: { color: colors.text, fontWeight: "700", fontSize: 18, flex: 1 },
  person: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6, paddingHorizontal: 12 },
  overlay: { flex: 1, flexDirection: "row", backgroundColor: colors.overlay },
  overlayRight: { flexDirection: "row-reverse" },
  sheet: { width: "86%", height: "100%", maxWidth: 380, backgroundColor: colors.surface, paddingBottom: 8 },
  darkSheet: { backgroundColor: colors.workspace, borderTopRightRadius: 18, borderBottomRightRadius: 18, overflow: "hidden" },
  sheetHeading: { paddingLeft: 16, paddingRight: 4, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, flexDirection: "row", alignItems: "center" },
  scrim: { flex: 1 },
});
