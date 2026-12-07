import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import TaskDeleteModal from "../components/tasks/TaskDeleteModal.tsx";

import CalendarPanel from "../components/calendar/CalendarPanel.tsx";
import ChatToolbar from "../components/chat/ChatToolbar.tsx";
import DirectComposer from "../components/chat/DirectComposer.tsx";
import DirectInfoModal from "../components/chat/DirectInfoModal.tsx";
import ProjectChatDirectory from "../components/chat/ProjectChatDirectory.tsx";
import BottomNav from "../components/ui/BottomNav.tsx";
import CalendarToolbar from "../components/ui/CalendarToolbar.tsx";
import ErrorBanner from "../components/ui/ErrorBanner.tsx";
import FeedNotice from "../components/ui/FeedNotice.tsx";
import Header from "../components/ui/Header.tsx";
import ProjectToolbar from "../components/ui/ProjectToolbar.tsx";
import SegmentedControl from "../components/ui/SegmentedControl.tsx";
import { useAccountNavigation } from "../hooks/useAccountNavigation.ts";
import type { useCalendarEvents } from "../hooks/useCalendarEvents.ts";
import type { useChat } from "../hooks/useChat.ts";
import { useGoogleCalendar } from "../hooks/useGoogleCalendar.ts";
import type { useProjectWorkspace } from "../hooks/useProjectWorkspace.ts";
import type { useProjects } from "../hooks/useProjects.ts";
import type { useReminders } from "../hooks/useReminders.ts";
import type { useTasks } from "../hooks/useTasks.ts";
import { styles } from "../styles/app.ts";
import { colors } from "../styles/theme.ts";
import type { CalendarEvent, InboxNotification, Task, User } from "../types/api.ts";
import type { MainView, ProjectTab } from "../types/index.ts";
import type { AppPreferences } from "../services/appPreferences.ts";
import AccountScreen, { accountPageTitles } from "./AccountScreen.tsx";
import MessagesScreen from "./MessagesScreen.tsx";
import MyTasksScreen from "./MyTasksScreen.tsx";
import NotificationsScreen from "./NotificationsScreen.tsx";
import ProjectDetailScreen from "./ProjectDetailScreen.tsx";
import ProjectListScreen from "./ProjectListScreen.tsx";

const viewTitles: Record<MainView, string> = {
  calendar: "Lịch của tôi",
  myTasks: "Việc của tôi",
  projects: "Dự án",
  project: "Dự án",
  messages: "Tin nhắn",
  account: accountPageTitles.home,
  notifications: "Thông báo",
};

const chatSections = [["direct", "Trực tiếp"], ["projects", "Kênh dự án"]] as const;

type Props = {
  user: User;
  appPreferences: AppPreferences;
  onAppPreferenceChange: <Key extends keyof AppPreferences>(key: Key, value: AppPreferences[Key]) => Promise<void>;
  mainView: MainView;
  tab: ProjectTab;
  drawerVisible: boolean;
  error: string;
  contentScroll: React.RefObject<ScrollView | null>;
  projectsController: ReturnType<typeof useProjects>;
  workspaceController: ReturnType<typeof useProjectWorkspace>;
  calendarController: ReturnType<typeof useCalendarEvents>;
  reminderController: ReturnType<typeof useReminders>;
  tasksController: ReturnType<typeof useTasks>;
  chatController: ReturnType<typeof useChat>;
  runAction: (action: () => Promise<unknown>) => void;
  onSelectMainView: (view: MainView) => void;
  onOpenProjectList: () => void;
  onSelectProjectTab: (tab: ProjectTab) => void;
  onDrawerVisibleChange: (visible: boolean) => void;
  onClearError: () => void;
  onError: (message: string) => void;
  onOpenProject: (projectId: string) => Promise<unknown>;
  onProjectChanged: () => Promise<void>;
  onOpenCalendarEvent: (event: CalendarEvent) => Promise<void>;
  onOpenNotification: (notification: InboxNotification) => Promise<void>;
  onLogout: () => Promise<void>;
};

export default function AppRouter({
  user,
  appPreferences,
  onAppPreferenceChange,
  mainView,
  tab,
  drawerVisible,
  error,
  contentScroll,
  projectsController,
  workspaceController,
  calendarController,
  reminderController,
  tasksController,
  chatController,
  runAction,
  onSelectMainView,
  onOpenProjectList,
  onSelectProjectTab,
  onDrawerVisibleChange,
  onClearError,
  onError,
  onOpenProject,
  onProjectChanged,
  onOpenCalendarEvent,
  onOpenNotification,
  onLogout,
}: Props) {
  const [chatSection, setChatSection] = useState<"direct" | "projects">("direct");
  const channelProject = useRef<string | null>(null);
  const [channelQuery, setChannelQuery] = useState("");
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const showDirectChat = mainView === "messages" && chatSection === "direct";
  const directContact = showDirectChat ? chatController.directContact : null;
  const project = workspaceController.project;
  const inProject = mainView === "project" && !!project;
  const projectChatActive = mainView === "project" && tab === "chat" && !!project;
  const { accountPage, backFromAccount, openAccountPage, notificationFilter, setNotificationFilter,
    hasUnreadNotifications, setHasUnreadNotifications,
    openNotifications, openInboxSettings, closeNotifications, bottomView, selectBottomTab } =
    useAccountNavigation(mainView, onSelectMainView);
  const googleCalendar = useGoogleCalendar({
    userId: user._id,
    visible: mainView === "account" && accountPage === "integrations",
    calendarVisible: mainView === "calendar",
    openAccount: () => openAccountPage("integrations"),
    onCalendarChanged: async () => { await calendarController.loadCalendar(true); },
  });

  const cameFromChannels = channelProject.current !== null && channelProject.current === project?._id;
  const backFromProject = () => {
    if (project?.parentProject && !cameFromChannels) {
      onDrawerVisibleChange(false);
      const parentId = project.rootProject;
      runAction(() => onOpenProject(parentId));
      return;
    }
    if (cameFromChannels) {
      channelProject.current = null;
      onDrawerVisibleChange(false);
      onSelectMainView("messages");
      return;
    }
    channelProject.current = null;
    onOpenProjectList();
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (directContact) chatController.closeDirectConversation();
      else if (mainView === "notifications") closeNotifications();
      else if (mainView === "account" && accountPage !== "home") backFromAccount();
      else if (inProject && !projectChatActive) backFromProject();
      else return false;
      return true;
    });
    return () => subscription.remove();
  });

  const refreshProjects = () => void projectsController.loadProjects().catch(() => undefined);
  const refreshCalendar = () => void calendarController.loadCalendar().catch(() => undefined);

  const projectListScreen = (
    <ProjectListScreen
      projects={projectsController.projects}
      status={projectsController.projectStatus}
      currentUserId={user._id}
      search={projectsController.projectSearch}
      ownershipFilter={projectsController.projectOwnershipFilter}
      dateFilter={projectsController.projectDateFilter}
      dateAnchor={projectsController.projectDateAnchor}
      page={projectsController.projectPage}
      createVisible={projectsController.projectCreateVisible}
      creating={projectsController.projectCreating}
      projectName={projectsController.projectName}
      projectKind={projectsController.projectKind}
      kind={projectsController.projectKindFilter}
      error={error}
      onOpenCreate={() => {
        onClearError();
        projectsController.setProjectCreateVisible(true);
      }}
      onCloseCreate={() => projectsController.setProjectCreateVisible(false)}
      onSearchChange={(value) => {
        projectsController.setProjectSearch(value);
        projectsController.setProjectPage(0);
      }}
      onOwnershipFilterChange={(value) => {
        projectsController.setProjectOwnershipFilter(value);
        projectsController.setProjectPage(0);
      }}
      onDateFilterChange={(filter, anchor) => {
        projectsController.setProjectDateFilter(filter);
        projectsController.setProjectDateAnchor(anchor);
        projectsController.setProjectPage(0);
      }}
      onPageChange={projectsController.setProjectPage}
      onInvitationsChanged={projectsController.loadProjects}
      onKindChange={projectsController.setProjectKindFilter}
      onProjectNameChange={(value) => {
        if (error) onClearError();
        projectsController.setProjectName(value);
      }}
      onProjectKindChange={projectsController.setProjectKind}
      onRefresh={refreshProjects}
      onOpenProject={(projectId) => {
        channelProject.current = null;
        runAction(() => onOpenProject(projectId));
      }}
      onCreateProject={() => runAction(projectsController.createProject)}
    />
  );

  const handleContentSizeChange = (_width: number, _height: number) => {
    if (showDirectChat && chatController.directContact)
      contentScroll.current?.scrollToEnd({ animated: true });
  };

  const projectDetailScreen = project && (
    <ProjectDetailScreen
      project={project}
      projects={projectsController.projects}
      tab={tab}
      currentUserId={user._id}
      events={workspaceController.events}
      discussions={workspaceController.discussions}
      documents={workspaceController.documents}
      progress={workspaceController.progress}
      resourceValues={workspaceController.resourceValues}
      resourceConflict={workspaceController.resourceConflict}
      resourceDirty={workspaceController.resourceDirty}
      savingResources={workspaceController.savingResources}
      onResetResourceDraft={workspaceController.resetResourceDraft}
      pendingCalendarEvent={calendarController.pendingCalendarEvent}
      defaultEventReminderOffsets={[reminderController.eventOffset]}
      error={error}
      tasksController={tasksController}
      chatController={chatController}
      runAction={runAction}
      onClearPendingEvent={() => calendarController.setPendingCalendarEvent(null)}
      onSelectCalendarEvent={calendarController.setPendingCalendarEvent}
      onSaveCalendarEvent={calendarController.saveCalendarEvent}
      onDeleteCalendarEvent={calendarController.deleteCalendarEvent}
      onRequestTaskDeletion={setTaskToDelete}
      onProjectChanged={onProjectChanged}
      onProjectDeleted={() => { channelProject.current = null; onOpenProjectList(); }}
      onDownloadDocument={workspaceController.downloadDocument}
      onOpenProject={onOpenProject}
      onSelectProjectTab={onSelectProjectTab}
      onBackFromChat={backFromProject}
      onResourceValueChange={workspaceController.setResourceValue}
      onSaveResources={workspaceController.saveResources}
      onError={onError}
    />
  );

  return (
    <KeyboardAvoidingView style={styles.frame} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {!directContact && <View pointerEvents="none" style={styles.topInsetBackdrop} />}
      <SafeAreaView style={styles.page}>
        <StatusBar
          barStyle={directContact ? "dark-content" : "light-content"}
          backgroundColor={directContact ? colors.surface : colors.workspace}
        />
        {!inProject && !directContact && (
          <Header
            title={mainView === "account" ? accountPageTitles[accountPage] : viewTitles[mainView]}
            hasUnreadNotifications={hasUnreadNotifications}
            onOpenNotifications={mainView === "notifications" || mainView === "account" ? undefined : openNotifications}
            onOpenSettings={mainView === "notifications" ? openInboxSettings : undefined}
            onBack={mainView === "notifications" ? closeNotifications
              : mainView === "account" && accountPage !== "home" ? backFromAccount : undefined}
          />
        )}
        {mainView === "calendar" && (
          <CalendarToolbar
            scope={calendarController.calendarScope}
            onScopeChange={calendarController.setCalendarScope}
            refreshing={calendarController.calendarStatus.refreshing}
            onRefresh={refreshCalendar}
          />
        )}
        {mainView === "project" && workspaceController.project && (
          <ProjectToolbar
            project={workspaceController.project}
            tab={tab}
            drawerVisible={drawerVisible}
            onOpenDrawer={() => onDrawerVisibleChange(true)}
            onCloseDrawer={() => onDrawerVisibleChange(false)}
            backLabel={cameFromChannels
              ? "Quay lại danh sách kênh"
              : project?.parentProject ? "Quay lại dự án cha" : "Danh sách dự án"}
            onBack={backFromProject}
            onSelectTab={onSelectProjectTab}
          />
        )}
        {directContact && (
          <ChatToolbar
            contact={directContact}
            refreshing={chatController.directOpening}
            blocked={
              chatController.blockedUserIds.includes(directContact.id)
            }
            onBack={chatController.closeDirectConversation}
            onRefresh={() => {
              runAction(() => chatController.openDirectConversation(directContact));
            }}
            onOpenInfo={() => chatController.setDirectInfoVisible(true)}
          />
        )}
        {showDirectChat && chatController.directContact && (
          <DirectInfoModal
            contact={chatController.directContact}
            currentUserId={user._id}
            messages={chatController.directMessages}
            visible={chatController.directInfoVisible}
            blocked={chatController.blockedUserIds.includes(
              chatController.directContact.id,
            )}
            onClose={() => chatController.setDirectInfoVisible(false)}
            onDownload={(attachment) =>
              runAction(() => chatController.downloadChatAttachment(attachment))
            }
            onToggleBlock={() =>
              chatController.confirmChangeDirectBlock(
                chatController.directContact!,
              )
            }
            onDeleteConversation={() =>
              chatController.confirmDeleteDirectConversation(
                chatController.directContact!,
              )
            }
          />
        )}
        {projectChatActive ? (
          <View style={styles.scroll}>
            <ErrorBanner message={error} onDismiss={onClearError} />
            {projectDetailScreen}
          </View>
        ) : <ScrollView
          ref={contentScroll}
          key={`${mainView}-${mainView === "project" ? tab : ""}-${mainView === "account" ? accountPage : ""}-${mainView === "messages" ? (showDirectChat ? chatController.directContact?.id || "contacts" : "channels") : ""}`}
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            directContact && chatController.directMessages.length > 0 && styles.directTimeline,
          ]}
          nestedScrollEnabled
          showsVerticalScrollIndicator
          persistentScrollbar={inProject && tab === "overview"}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={handleContentSizeChange}
        >
          <ErrorBanner message={error} onDismiss={onClearError} />
          {mainView === "myTasks" && (
            <MyTasksScreen onOpenTask={(task) => runAction(() => tasksController.openTaskFromCalendar(task))} />
          )}
          {mainView === "calendar" && (
            <FeedNotice
              subject="lịch"
              status={calendarController.calendarStatus}
              onRetry={refreshCalendar}
            />
          )}
          {mainView === "calendar" && calendarController.calendarStatus.ready && (
            <CalendarPanel
              scope={calendarController.calendarScope}
              initialEvent={calendarController.pendingCalendarEvent}
              initialMode={appPreferences.calendarMode}
              onInitialEventHandled={() => calendarController.setPendingCalendarEvent(null)}
              tasks={calendarController.calendarTasks}
              events={calendarController.calendarEvents}
              projects={projectsController.projects}
              defaultReminderOffsets={[reminderController.eventOffset]}
              onSaveEvent={calendarController.saveCalendarEvent}
              onDeleteEvent={calendarController.deleteCalendarEvent}
              onOpenTask={(task) =>
                runAction(() => tasksController.openTaskFromCalendar(task))
              }
              onOpenProjectEvent={(event) =>
                runAction(() => onOpenCalendarEvent(event))
              }
              onError={onError}
            />
          )}
          {mainView === "projects" && projectListScreen}
          {mainView === "project" && (projectDetailScreen || projectListScreen)}
          {mainView === "messages" && !directContact && (
            <SegmentedControl
              label="Loại cuộc trò chuyện"
              options={chatSections}
              value={chatSection}
              onChange={(section) => {
                setChatSection(section);
                if (section === "projects") refreshProjects();
              }}
            />
          )}
          {mainView === "messages" && chatSection === "projects" && (
            <FeedNotice subject="kênh dự án" status={projectsController.projectStatus} onRetry={refreshProjects} />
          )}
          {mainView === "messages" && chatSection === "projects" && projectsController.projectStatus.ready && (
            <ProjectChatDirectory
              projects={projectsController.projects}
              query={channelQuery}
              onQueryChange={setChannelQuery}
              onOpenProject={(projectId) => runAction(async () => {
                await onOpenProject(projectId);
                channelProject.current = projectId;
                onSelectProjectTab("chat");
              })}
            />
          )}
          {showDirectChat && (
            <MessagesScreen
              currentUserId={user._id}
              contacts={chatController.chatContacts}
              contactsLoading={chatController.chatContactsLoading}
              contactsReady={chatController.chatContactsReady}
              search={chatController.chatSearch}
              searchResults={chatController.chatSearchResults}
              searchStatus={chatController.chatSearchStatus}
              blockedUserIds={chatController.blockedUserIds}
              selectedContact={chatController.directContact}
              messages={chatController.messages}
              selectedMessages={chatController.directMessages}
              opening={chatController.directOpening}
              onSearchChange={chatController.changeChatSearch}
              onSearch={() => void chatController.searchDirectUsers()}
              onRefreshContacts={() =>
                runAction(chatController.loadDirectConversations)
              }
              onOpenContact={(contact) =>
                runAction(() => chatController.openDirectConversation(contact))
              }
              onShowContactActions={chatController.showDirectConversationActions}
              onRecallMessage={chatController.confirmRecallMessage}
              onDownloadAttachment={(attachment) =>
                runAction(() => chatController.downloadChatAttachment(attachment))
              }
            />
          )}
          {mainView === "account" && <AccountScreen
              user={user}
              page={accountPage}
              preferences={appPreferences}
              reminders={reminderController}
              googleCalendar={googleCalendar}
              hasUnreadNotifications={hasUnreadNotifications}
              onOpenPage={openAccountPage}
              onOpenInbox={openNotifications}
              onOpenDeviceSettings={() => runAction(Linking.openSettings)}
              onPreferenceChange={(key, value) => runAction(() => onAppPreferenceChange(key, value))}
              runAction={runAction}
              onLogout={() => runAction(onLogout)}
          />}
          {mainView === "notifications" && (
            <NotificationsScreen
              onOpen={onOpenNotification}
              onError={onError}
              onUnreadChange={setHasUnreadNotifications}
              filter={notificationFilter}
              onFilterChange={setNotificationFilter}
            />
          )}
        </ScrollView>}
        {showDirectChat && chatController.directContact && (
          <DirectComposer
            contact={chatController.directContact}
            body={chatController.directMessageBody}
            blocked={chatController.blockedUserIds.includes(
              chatController.directContact.id,
            )}
            sending={chatController.directSending}
            uploading={chatController.directUploading}
            onBodyChange={chatController.setDirectMessageBody}
            onSend={() => runAction(chatController.sendDirectMessage)}
            onAttach={() =>
              runAction(chatController.pickAndSendDirectAttachments)
            }
          />
        )}
        <BottomNav currentView={bottomView} onSelect={selectBottomTab} />
        {taskToDelete && (
          <TaskDeleteModal
            task={taskToDelete}
            onCancel={() => setTaskToDelete(null)}
            onConfirm={() => {
              setTaskToDelete(null);
              runAction(() => tasksController.deleteTask(taskToDelete));
            }}
          />
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
