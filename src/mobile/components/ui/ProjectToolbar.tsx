import { createContext, useState, type ReactNode, type RefObject } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { projectRoleLabels } from "../../../shared/memberPermissions.ts";
import { projectChannelLabel, type ChatGroup, type StoredMessage } from "../../domain/chat.ts";
import { idOf } from "../../domain/projectPolicy.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import { styles as appStyles } from "../../styles/app.ts";
import type { ChatContact, DocumentRow, Project, Task } from "../../types/api.ts";
import { projectTabLabels, type MainView, type ProjectTab } from "../../types/index.ts";
import ChannelThread, { type OpenThread } from "../chat/ChannelThread.tsx";
import Icon, { type IconName } from "./Icon.tsx";
import IconButton from "./IconButton.tsx";
import { GlobalNavigation } from "./BottomNav.tsx";
import NotificationBell from "./NotificationBell.tsx";

export const WorkspaceThreadContext = createContext<(thread: OpenThread) => void>(() => {});

const navigation = {
  chat: ["message-square", "Chat"], tasks: ["check-square", "Tasks"], documents: ["folder", "Files"],
  overview: ["grid", "Overview"], children: ["git-branch", "Subprojects"], calendar: ["calendar", "Calendar"],
  progress: ["bar-chart-2", "Progress"], discussion: ["message-circle", "Discussions"], answers: ["message-circle", "DayMate Assistant"],
  resources: ["briefcase", "Resources"], members: ["users", "People & access"], management: ["settings", "Project settings"],
} as const satisfies Record<ProjectTab, readonly [IconName, string]>;

type Props = {
  project: Project;
  projects: Project[];
  userId: string;
  userName: string;
  tab: ProjectTab;
  groups: ChatGroup[];
  group: ChatGroup | null;
  messages: StoredMessage[];
  contacts: ChatContact[];
  tasks: Task[];
  documents: DocumentRow[];
  drawerVisible: boolean;
  unread: boolean;
  onDrawerChange: (open: boolean) => void;
  onTab: (tab: ProjectTab) => void;
  onProject: (id: string) => void;
  onGroup: (group: ChatGroup) => void;
  onContact: (contact?: ChatContact) => void;
  onProjects: () => void;
  onBack: () => void;
  onInbox: () => void;
  onProfile: () => void;
  onGlobalView: (view: MainView) => void;
  onTask: (task: Task) => void;
  onFile: (file: DocumentRow) => void;
  contentScroll: RefObject<ScrollView | null>;
  notice: ReactNode;
  children: ReactNode;
};

function RailRow({ icon, label, active, onPress, badge, nested }: {
  icon: IconName; label: string; active?: boolean; onPress: () => void; badge?: number; nested?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={({ pressed }) => [s.railRow, nested && s.nested, active && s.selected, pressed && s.pressed]}>
    <Icon name={icon} color={active ? colors.primaryDark : colors.textSoft} size={17} />
    <Text numberOfLines={1} style={[s.rowLabel, active && s.selectedLabel]}>{label}</Text>
    {!!badge && <Text style={s.badge}>{badge > 99 ? "99+" : badge}</Text>}
  </Pressable>;
}

function SideSheet({ visible, right, onClose, children, title }: {
  visible: boolean; right?: boolean; onClose: () => void; children: ReactNode; title: string;
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <KeyboardAvoidingView style={[s.overlay, right && s.overlayRight]} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <SafeAreaView edges={["top", "bottom"]} style={s.sheet} accessibilityViewIsModal>
        <View style={s.sheetHeading}>
          <Text accessibilityRole="header" style={s.panelTitle}>{title}</Text>
          <IconButton icon="x" label={title} onPress={onClose} />
        </View>
        {children}
      </SafeAreaView>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={title} />
    </KeyboardAvoidingView>
  </Modal>;
}

export default function ProjectWorkspace(props: Props) {
  const { project, projects, userId, userName, tab, group, groups, messages, contacts, tasks, documents, drawerVisible,
    unread, onDrawerChange, onTab, onProject, onGroup, onContact, onProjects, onBack, onInbox, onProfile, onGlobalView, onTask, onFile, contentScroll, notice, children } = props;
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const rail = width >= 800;
  const permanentDetails = width >= 1190;
  const [thread, setThread] = useState<OpenThread | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [mobileDetails, setMobileDetails] = useState(false);
  const [query, setQuery] = useState("");
  const [switching, setSwitching] = useState(false);
  const startsAtRoot = project.kind === "hierarchical" && !project.parentProject;
  const activeGroup = group?.projectId === project._id ? group : null;
  const currentThread = tab === "chat" && thread?.group.id === activeGroup?.id ? thread : null;
  const channels = groups.filter((item) => item.projectId === project._id);
  const visibleProjects = projects.filter((item) =>
    item._id !== project._id && (!item.parentProject || item.parentProject === project.rootProject));
  const unreadByChannel = new Map<string, number>();
  for (const row of messages) {
    if (!row.message.groupId || row.message.receiverId !== userId || row.message.recalledAt || row.status === "read" || row.message.senderId === userId) continue;
    unreadByChannel.set(row.message.groupId, (unreadByChannel.get(row.message.groupId) ?? 0) + 1);
  }
  const matches = (name: string) => name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const mainTabs: ProjectTab[] = ["chat", "tasks", "documents", "overview"];
  const otherTabs: ProjectTab[] = [...(startsAtRoot ? ["children" as const] : ["progress" as const]), "calendar", "discussion", "members", "answers", "resources", "management"];
  const tabLabel = (item: ProjectTab) => item === "chat" ? t("Trao đổi", "Chat")
    : item === "tasks" && startsAtRoot ? t("Việc tổng", "Program tasks")
    : item === "members" ? t("Thành viên và quyền", "People & access")
    : item === "answers" ? t("Trợ lý DayMate", "DayMate Assistant")
    : t(projectTabLabels[item], navigation[item][1]);
  const closeDrawer = () => onDrawerChange(false);
  const select = (item: ProjectTab) => { closeDrawer(); onTab(item); };
  const go = (action: () => void) => { closeDrawer(); action(); };
  const memberLabel = t("Thành viên", "Members");
  const projectLabel = t("Dự án", "Projects");
  const closeLabel = t("Đóng", "Close");
  const openTasks = tasks.filter((task) => task.status !== "done").sort((a, b) =>
    (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity)).slice(0, 3);
  const localeRole = projectRoleLabels[project.myRole]?.[language];

  const sidebar = <View style={s.sidebarInner}>
    <Pressable onPress={() => setSwitching(!switching)} style={s.brand} accessibilityRole="button" accessibilityState={{ expanded: switching }}>
      <View style={s.brandMark}><Icon name="layers" size={19} color={colors.onWorkspace} /></View>
      <View style={s.flex}>
        <Text style={s.brandName}>DayMate</Text>
        <Text numberOfLines={1} style={s.secondary}>{project.name}</Text>
      </View>
      <Icon size={16} name={switching ? "chevron-up" : "chevron-down"} />
    </Pressable>
    <TextInput value={query} onChangeText={setQuery} placeholder={t("Tìm kênh hoặc dự án", "Find a channel or project")}
      placeholderTextColor={colors.textSoft} style={s.search} accessibilityLabel={t("Tìm trong thanh bên", "Search workspace sidebar")} />
    <ScrollView style={s.flex} contentContainerStyle={s.railContent} keyboardShouldPersistTaps="handled">
      <RailRow icon="inbox" label={t("Thông báo", "Inbox")} badge={unread ? 1 : undefined} onPress={() => go(onInbox)} />
      {switching && <>
        <Text style={s.section}>{projectLabel}</Text>
        <RailRow icon="grid" label={t("Tất cả dự án", "All projects")} onPress={() => go(onProjects)} />
        {visibleProjects.filter((item) => matches(item.name)).map((item) => <RailRow key={item._id}
          icon={item.parentProject ? "git-branch" : "folder"} label={item.name} onPress={() => go(() => onProject(item._id))} />)}
      </>}
      <Text style={s.section}>{t("Kênh dự án", "Project channels")}</Text>
      {channels.filter((item) => matches(projectChannelLabel(item, language))).map((item) => <RailRow key={item.id} nested
        icon={item.members.includes(userId) ? "hash" : "lock"} label={projectChannelLabel(item, language)} badge={unreadByChannel.get(item.id)}
        active={tab === "chat" && item.id === activeGroup?.id} onPress={() => go(() => onGroup(item))} />)}
      <Text style={s.section}>{projectLabel}</Text>
      {otherTabs.map((item) => <RailRow key={item} icon={navigation[item][0]} label={tabLabel(item)} active={tab === item} onPress={() => select(item)} />)}
      <Text style={s.section}>{t("Tin nhắn riêng", "Direct messages")}</Text>
      {contacts.filter((contact) => matches(contact.name)).slice(0, 5).map((contact) => <RailRow key={contact.id}
        icon="user" label={contact.name} onPress={() => go(() => onContact(contact))} />)}
      <RailRow icon="message-circle" label={t("Mở tin nhắn", "Open messages")} onPress={() => go(() => onContact())} />
    </ScrollView>
    <Pressable accessibilityRole="button" onPress={() => go(onProfile)} style={s.profile}>
      <View style={s.avatar}><Text style={s.selectedLabel}>{userName.trim().charAt(0).toUpperCase()}</Text></View>
      <View style={s.flex}><Text numberOfLines={1} style={s.rowLabel}>{userName}</Text><Text style={s.secondary}>{t("Cài đặt cá nhân", "Account settings")}</Text></View>
      <Icon name="settings" size={17} />
    </Pressable>
  </View>;
  const details = <ScrollView style={s.flex} contentContainerStyle={s.details} keyboardShouldPersistTaps="handled">
    <Text style={s.panelTitle}>{t("Thông tin dự án", "Project details")}</Text>
    {!!project.description && <Text style={s.secondary}>{project.description}</Text>}
    <Text style={s.section}>{t("Công việc sắp tới", "Upcoming work")}</Text>
    {openTasks.map((task) => <RailRow key={task._id} icon="check-square" label={task.title} onPress={() => { setMobileDetails(false); onTask(task); }} />)}
    {!openTasks.length && <Text style={s.secondary}>{t("Chưa có việc đang mở", "No open tasks")}</Text>}
    <Text style={s.section}>{t("Tệp trong dự án", "Project files")} · {documents.length}</Text>
    {documents.slice(0, 4).map((file) => <RailRow key={file._id} icon="file" label={file.name} onPress={() => { setMobileDetails(false); onFile(file); }} />)}
    <RailRow icon="folder" label={tabLabel("documents")} onPress={() => { setMobileDetails(false); select("documents"); }} />
    <Text style={s.section}>{memberLabel} · {project.members.length}</Text>
    {project.members.slice(0, 5).map((person) => typeof person !== "string" && <View key={idOf(person)} style={s.person}>
      <View style={s.avatar}><Text style={s.selectedLabel}>{person.name.trim().charAt(0).toUpperCase()}</Text></View>
      <Text numberOfLines={1} style={s.rowLabel}>{person.name}</Text>
    </View>)}
    <RailRow icon="users" label={tabLabel("members")} onPress={() => { setMobileDetails(false); select("members"); }} />
  </ScrollView>;
  const detailLabel = t("Chi tiết", "Details");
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

  return <SafeAreaView style={s.page}>
    <View style={s.frame}>
      {rail && <View style={s.sidebar}>{sidebar}</View>}
      <View style={s.main}>
        <View style={s.top}>
          {!rail && <IconButton compact icon="menu" label={t("Mở danh sách dự án và kênh", "Open projects and channels")} onPress={() => onDrawerChange(true)} />}
          <IconButton compact icon="arrow-left" label={t("Quay về màn dự án trước", "Back to previous project screen")} onPress={onBack} />
          <View style={s.identity}>
            <Icon name={tab === "chat" && activeGroup ? "hash" : "folder"} size={18} color={colors.primaryDark} />
            <View style={s.flex}>
              <Text accessibilityRole="header" style={s.title} numberOfLines={1}>{tab === "chat" && activeGroup ? projectChannelLabel(activeGroup, language) : project.name}</Text>
              <Text numberOfLines={1} style={s.secondary}>{tab === "chat" && activeGroup ? project.name : localeRole}</Text>
            </View>
          </View>
          <NotificationBell compact unread={unread} onPress={onInbox} />
          <IconButton compact icon="sidebar" label={detailLabel} onPress={() => permanentDetails ? setDetailsOpen(!detailsOpen) : setMobileDetails(true)} />
        </View>
        <View accessibilityRole="tablist" style={s.tabs}>
          {mainTabs.map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === tab }}
            onPress={() => select(item)} style={[s.tab, tab === item && s.activeTab]}>
            <Icon name={navigation[item][0]} size={16} color={tab === item ? colors.primaryDark : colors.textSoft} />
            <Text numberOfLines={1} style={[s.tabText, tab === item && s.selectedLabel]}>{tabLabel(item)}</Text>
          </Pressable>)}
        </View>
        <WorkspaceThreadContext.Provider value={openThread}>
          {tab === "chat" || tab === "answers"
            ? <View style={appStyles.scroll}>{notice}{children}</View>
            : <ScrollView ref={contentScroll} key={tab} style={appStyles.scroll} contentContainerStyle={appStyles.content}
                nestedScrollEnabled keyboardShouldPersistTaps="handled" persistentScrollbar={tab === "overview"}>
                {notice}{children}
              </ScrollView>}
        </WorkspaceThreadContext.Provider>
      </View>
      {permanentDetails && detailsOpen && <View style={s.detailRail}>{detailContent}</View>}
    </View>
    <GlobalNavigation currentView="project" onSelect={onGlobalView} />
    {!rail && <SideSheet visible={drawerVisible} title={closeLabel} onClose={closeDrawer}>{sidebar}</SideSheet>}
    {!permanentDetails && <SideSheet visible={mobileDetails} title={detailLabel} right onClose={() => setMobileDetails(false)}>{detailContent}</SideSheet>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  frame: { flex: 1, flexDirection: "row", backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0 },
  main: { flex: 1, minWidth: 0 },
  sidebar: { width: 236, borderRightWidth: 1, borderColor: colors.border, backgroundColor: "#F8FAFC" },
  sidebarInner: { flex: 1, minWidth: 0, gap: 7, paddingHorizontal: 10 },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 64, paddingHorizontal: 4 },
  brandMark: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 16, color: colors.text, fontWeight: "800" },
  search: { height: 42, borderRadius: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, color: colors.text, paddingHorizontal: 10 },
  railContent: { paddingBottom: 12, gap: 2 },
  railRow: { minHeight: 42, paddingHorizontal: 8, borderRadius: 8, backgroundColor: "transparent", flexDirection: "row", alignItems: "center", gap: 8 },
  nested: { marginLeft: 6 },
  selected: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.65 },
  rowLabel: { color: colors.text, fontSize: 13, fontWeight: "600", flex: 1 },
  selectedLabel: { color: colors.primaryDark, fontWeight: "800" },
  badge: { minWidth: 20, textAlign: "center", color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 4, fontWeight: "800" },
  section: { color: colors.textSoft, fontSize: 12, fontWeight: "700", marginTop: 12, marginBottom: 4, marginHorizontal: 6 },
  profile: { flexDirection: "row", gap: 10, alignItems: "center", minHeight: 55, borderTopWidth: 1, borderColor: colors.border },
  avatar: { width: 29, height: 29, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  top: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: colors.border },
  identity: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 5, marginHorizontal: 4 },
  title: { color: colors.text, fontWeight: "800", fontSize: 17 },
  secondary: { color: colors.textSoft, fontSize: 12, lineHeight: 17 },
  tabs: { minHeight: 45, flexDirection: "row", borderBottomWidth: 1, borderColor: colors.border, paddingHorizontal: 7 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderBottomWidth: 2, borderColor: "transparent" },
  activeTab: { borderColor: colors.primary },
  tabText: { color: colors.textSoft, fontSize: 12, fontWeight: "700", flexShrink: 1 },
  detailRail: { width: 250, borderLeftWidth: 1, borderColor: colors.border, backgroundColor: "#FFFFFF" },
  details: { padding: 12, gap: 4 },
  panelTitle: { color: colors.text, fontWeight: "800", fontSize: 16, flex: 1 },
  person: { flexDirection: "row", gap: 8, alignItems: "center", padding: 5 },
  overlay: { flex: 1, flexDirection: "row", backgroundColor: colors.overlay },
  overlayRight: { flexDirection: "row-reverse" },
  sheet: { width: "83%", maxWidth: 365, backgroundColor: "#F8FAFC", paddingBottom: 8 },
  sheetHeading: { paddingHorizontal: 12, borderBottomWidth: 1, borderColor: colors.border, flexDirection: "row", alignItems: "center" },
  scrim: { flex: 1 },
});
