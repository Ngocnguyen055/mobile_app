import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Linking, RefreshControl, StatusBar, useWindowDimensions, View } from "react-native";
import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import TaskDeleteModal from "../components/tasks/TaskDeleteModal.tsx";

import CalendarPanel, { type CalendarSession } from "../components/calendar/CalendarPanel.tsx";
import ChatToolbar from "../components/chat/ChatToolbar.tsx";
import FormScrollView from "../components/ui/FormScrollView.tsx";
import KeyboardFrame from "../components/ui/KeyboardFrame.tsx";
import DirectComposer from "../components/chat/DirectComposer.tsx";
import GroupComposer from "../components/chat/GroupComposer.tsx";
import { ChatCallProvider } from "../components/chat/ProjectCallButton.tsx";
import DirectInfoModal from "../components/chat/DirectInfoModal.tsx";
import ProjectChatDirectory from "../components/chat/ProjectChatDirectory.tsx";
import DayMateAssistantModal from "../components/projects/DayMateAssistantModal.tsx";
import { reconcileEventReminders, reconcileReminders } from "../services/reminders.ts";
import { WorkspaceFrame } from "../components/ui/BottomNav.tsx";
import ErrorBanner from "../components/ui/ErrorBanner.tsx";
import FeedNotice from "../components/ui/FeedNotice.tsx";
import Header from "../components/ui/Header.tsx";
import FloatingAddButton from "../components/ui/FloatingAddButton.tsx";
import ProjectWorkspace from "../components/ui/ProjectToolbar.tsx";
import SegmentedControl from "../components/ui/SegmentedControl.tsx";
import { useDirectChatScroll } from "../hooks/chat/useDirectChatScroll.ts";
import { useChatAlerts } from "../hooks/chat/useChatAlerts.ts";
import { useAccountNavigation } from "../hooks/useAccountNavigation.ts";
import { useDayMateAssistant } from "../hooks/useDayMateAssistant.ts";
import { useAssistantAccess } from "../hooks/useAssistantAccess.ts";
import { usePullToRefresh } from "../hooks/usePullToRefresh.ts";
import { useGoogleCalendar } from "../hooks/useGoogleCalendar.ts";
import { styles } from "../styles/app.ts";
import { colors } from "../styles/theme.ts";
import { useLanguage, useUiCopy } from "../services/language.ts";
import { loadChatUser, loadProjectChatGroups } from "../services/api/chat.ts";
import { canCreateTask } from "../domain/projectPolicy.ts";
import { isPlanTaskView } from "../utils/projectWork.ts";
import AccountScreen, { accountPageEnglishTitles, accountPageTitles } from "./AccountScreen.tsx";
import MessagesScreen from "./MessagesScreen.tsx";
import MyTasksScreen, { type MyTasksSession } from "./MyTasksScreen.tsx";
import NotificationsScreen from "./NotificationsScreen.tsx";
import ProjectDetailScreen from "./ProjectDetailScreen.tsx";
import ProjectListScreen from "./ProjectListScreen.tsx";

import type { AppRouterProps as Props } from "./appRouterTypes.ts";
import type { Task } from "../types/api.ts";
import { appViewLabels } from "../types/index.ts";
import SearchOverlay from "./SearchOverlay.tsx";

export default function AppRouter({
  user,
  appPreferences,
  onAppPreferenceChange,
  mainView,
  tab,
  drawerVisible,
  error,
  invitation,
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
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const chatSections = [["direct", t("Trực tiếp", "Direct")], ["projects", t("Kênh dự án", "Project channels")]] as const;
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const [chatSection, setChatSection] = useState<"direct" | "projects">("direct");
  const channelProject = useRef<string | null>(null);
  const personalOrigin = useRef<{ projectId: string; view: "calendar" | "myTasks" } | null>(null);
  const calendarSession = useRef<CalendarSession | null>(null);
  const myTasksSession = useRef<MyTasksSession | null>(null);
  useEffect(() => { calendarSession.current = null; }, [appPreferences.calendarMode]);
  const [channelQuery, setChannelQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [calendarAdd, setCalendarAdd] = useState<{ label: string; onPress: () => void } | null>(null);
  const registerCalendarAdd = useCallback((action: { label: string; onPress: () => void } | null) => setCalendarAdd(action), []);
  const showDirectChat = mainView === "messages" && chatSection === "direct";
  const directContact = showDirectChat ? chatController.directContact : null;
  const directTimeline = useDirectChatScroll(directContact?.id, user._id, chatController.directMessages, contentScroll);
  const project = workspaceController.project;
  const inProject = mainView === "project" && !!project;
  const projectTab = tab === "tasks" && project && isProjectGroup(project) &&
    tasksController.taskView !== "people" && !tasksController.taskEditorVisible ? "children" : tab;
  const projectChatActive = inProject && tab === "chat";
  const unreadChats = useMemo(() => ({
    direct: new Set(chatController.unread.directIds),
    channels: new Set(chatController.unread.channels.map((channel) => channel.id)),
    projects: new Set(chatController.unread.channels.map((channel) => channel.projectId)),
  }), [chatController.unread]);
  const unreadMessages = !!(unreadChats.direct.size || unreadChats.channels.size);
  const unreadSections = new Set<"direct" | "projects">();
  if (unreadChats.direct.size) unreadSections.add("direct");
  if (unreadChats.channels.size) unreadSections.add("projects");
  useChatAlerts({
    userId: user._id, chat: chatController, projects: projectsController.projects,
    directId: directContact?.id, groupId: projectChatActive && !drawerVisible && chatController.groupConversationOpen
      ? chatController.group?.id : undefined,
    allowed: reminderController.notificationsReady === true,
    openSection: (section) => {
      onDrawerVisibleChange(false);
      chatController.closeDirectConversation();
      setChatSection(section);
      onSelectMainView("messages");
    },
    onOpenProject, onSelectProjectTab, runAction,
  });
  const { accountPage, backFromAccount, openAccountPage, notificationFilter, setNotificationFilter,
    hasUnreadNotifications, setHasUnreadNotifications, setHasPendingInvitations,
    openNotifications, openInboxSettings, closeNotifications, bottomView, selectBottomTab, openGuideScreen } =
    useAccountNavigation(mainView, onSelectMainView, invitation);
  const assistant = useDayMateAssistant({ activeProjectId: inProject ? project?._id ?? null : null,
    runAction, onOpenProject, onSelectProjectTab, onOpenCalendarEvent, onOpenProjectList, openGuideScreen,
    workspace: workspaceController, tasks: tasksController, chat: chatController });
  const inboxToolbar = { hasUnreadNotifications, onOpenNotifications: openNotifications };
  const assistantAccess = useAssistantAccess(user._id, !!assistant.scope || (mainView === "account" && accountPage === "settings"));
  const googleCalendar = useGoogleCalendar({
    userId: user._id,
    visible: mainView === "account" && accountPage === "integrations",
    calendarVisible: mainView === "calendar",
    openAccount: () => openAccountPage("integrations"),
    onCalendarChanged: async () => { await calendarController.loadCalendar(true); },
  });

  const cameFromChannels = channelProject.current !== null && channelProject.current === project?._id;
  const backFromProject = () => {
    onDrawerVisibleChange(false);
    const origin = personalOrigin.current;
    if (origin && origin.projectId === project?._id) {
      personalOrigin.current = null;
      onSelectMainView(origin.view);
      return;
    }
    if (cameFromChannels) {
      channelProject.current = null;
      onSelectMainView("messages");
      return;
    }
    if (project?.parentProject && projectsController.projects.some((item) => item._id === project.rootProject)) {
      runAction(() => onOpenProject(project.rootProject));
      return;
    }
    channelProject.current = null;
    onOpenProjectList();
  };
  const openPersonalTask = (task: Task, view: "calendar" | "myTasks") => runAction(async () => {
    const projectId = typeof task.project === "string" ? task.project : task.project?._id;
    channelProject.current = null;
    await tasksController.openTaskFromCalendar(task);
    if (projectId) personalOrigin.current = { projectId, view };
  });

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

  useEffect(() => {
    if (inProject && !chatController.chatContactsReady)
      void chatController.loadDirectConversations().catch(() => {});
  }, [inProject, chatController.chatContactsReady]);
  const refreshProjects = () => projectsController.loadProjects().catch(() => undefined);
  const refreshCalendar = () => calendarController.loadCalendar().catch(() => undefined);
  const pullToRefresh = usePullToRefresh({ mainView, chatSection, directContact, runAction, reloadCalendar: refreshCalendar, reloadProjects: refreshProjects, chat: chatController });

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
        personalOrigin.current = null;
        runAction(() => onOpenProject(projectId));
      }}
      onCreateProject={() => runAction(projectsController.createProject)}
    />
  );

  const chatGroup = chatController.group?.projectId === project?._id ? chatController.group : null;
  const groupComposer = project && chatGroup && chatGroup.members.includes(user._id) && !project.archived && !chatGroup.archived && (
    <GroupComposer group={chatGroup} body={chatController.messageBody} uploading={chatController.groupUploading}
      onBodyChange={chatController.setMessageBody}
      onSend={() => runAction(chatController.sendChat)}
      onAttach={() => runAction(chatController.pickAndSendGroupAttachments)}
      onCreateTask={canCreateTask(project) ? () => tasksController.beginNewTask() : undefined} />
  );
  const openCallChannel = async (projectId: string, channelId: string) => {
    const group = chatGroup?.id === channelId ? chatGroup
      : (await loadProjectChatGroups(projectId)).find((item) => item.id === channelId);
    if (!group) throw new Error(t("Kênh họp không khả dụng.", "This call channel is unavailable."));
    if (!inProject || project?._id !== projectId) await onOpenProject(projectId);
    onDrawerVisibleChange(false);
    chatController.setGroup(group);
    onSelectProjectTab("chat");
  };

  const openDirectCall = async (peerId: string) => {
    if (directContact?.id === peerId) return;
    const contact = chatController.chatContacts.find((item) => item.id === peerId) ?? await loadChatUser(peerId);
    onDrawerVisibleChange(false);
    setChatSection("direct");
    onSelectMainView("messages");
    await chatController.openDirectConversation(contact);
  };

  const projectDetailScreen = project && (
    <ProjectDetailScreen
      project={project}
      projects={projectsController.projects}
      tab={projectTab}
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
      composer={groupComposer}
      unreadChannelIds={unreadChats.channels}
      canMarkChatRead={!drawerVisible && !searchOpen}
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
      onBackFromChat={cameFromChannels ? backFromProject : () => onSelectProjectTab("overview")}
      onResourceValueChange={workspaceController.setResourceValue}
      onSaveResources={workspaceController.saveResources}
      onError={onError}
    />
  );

  const projectLayout = inProject && project ? (
    <KeyboardFrame style={styles.frame}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <ProjectWorkspace key={project._id} project={project} projects={projectsController.projects}
        userId={user._id} userName={user.name} tab={projectTab} planView={isPlanTaskView(tasksController.taskView)} onPlanChange={tasksController.selectTaskArea} drawerVisible={drawerVisible} unread={hasUnreadNotifications}
        groups={chatController.groups} group={chatController.group}
        unreadChannelIds={unreadChats.channels} unreadMessages={unreadMessages}
        tasks={tasksController.tasks} documents={workspaceController.documents} contentScroll={contentScroll}
        notice={<ErrorBanner message={error} onDismiss={onClearError} />}
        onDrawerChange={onDrawerVisibleChange} onTab={onSelectProjectTab}
        onProjects={onOpenProjectList} onBack={backFromProject} onInbox={openNotifications} onProfile={() => openAccountPage("settings")}
        onAssistant={() => assistant.onScope(project._id)}
        onGlobalView={(view) => view === "projects" ? onOpenProjectList() : selectBottomTab(view)}
        onProject={(id) => runAction(() => onOpenProject(id))}
        onGroup={(channel) => {
          onSelectProjectTab("chat");
          runAction(() => chatController.selectProjectGroup(channel));
        }}
        onOpenMessages={() => {
          setChatSection("direct");
          onSelectMainView("messages");
          chatController.closeDirectConversation();
        }}
        onTask={(task) => runAction(() => tasksController.openTaskInList(task))}
        onFile={(file) => runAction(() => workspaceController.downloadDocument(file))}
      >
        {projectDetailScreen}
      </ProjectWorkspace>
      {taskToDelete && <TaskDeleteModal task={taskToDelete} onCancel={() => setTaskToDelete(null)} onConfirm={() => {
        setTaskToDelete(null);
        runAction(() => tasksController.deleteTask(taskToDelete));
      }} />}
    </KeyboardFrame>
  ) : null;

  return <ChatCallProvider key={user._id} userId={user._id} messages={chatController.messages} blockedUserIds={chatController.blockedUserIds}
    channelId={chatGroup?.id} composer={groupComposer} onOpenChannel={openCallChannel} onOpenDirect={openDirectCall}>{projectLayout ?? (
    <KeyboardFrame style={styles.frame}>
      {!directContact && <View pointerEvents="none" style={styles.topInsetBackdrop} />}
      <WorkspaceFrame currentView={bottomView} onSelect={selectBottomTab} isLargeScreen={isLargeScreen}
        unreadMessages={unreadMessages} hideBottomNav={!!directContact || mainView === "notifications"}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
        {!inProject && !directContact && !(mainView === "calendar" && calendarController.calendarStatus.ready) && (
          <Header
            title={mainView === "account" ? t(accountPageTitles[accountPage], accountPageEnglishTitles[accountPage])
              : mainView === "calendar" || mainView === "myTasks" ? "DayMate" : t(...appViewLabels[mainView])}
            hasUnreadNotifications={hasUnreadNotifications}
            userName={user.name}
            onOpenAccount={mainView === "account" || mainView === "notifications" ? undefined : () => openAccountPage("home")}
            onOpenAssistant={mainView === "notifications" ? undefined : () => assistant.onScope(null)}
            onOpenSearch={mainView === "account" || mainView === "notifications" ? undefined : () => setSearchOpen(true)}
            onOpenNotifications={mainView === "notifications" || mainView === "account" ? undefined : openNotifications}
            onOpenSettings={mainView === "notifications" ? openInboxSettings : undefined}
            onBack={mainView === "notifications" ? closeNotifications
              : mainView === "account" && accountPage !== "home" ? backFromAccount : undefined}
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
            {...inboxToolbar}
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
        <View style={styles.scrollHost}>
        <FormScrollView
          ref={contentScroll}
          key={`${mainView}-${mainView === "project" ? tab : ""}-${mainView === "account" ? accountPage : ""}-${mainView === "messages" ? (showDirectChat ? chatController.directContact?.id || "contacts" : "channels") : ""}`}
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            isLargeScreen && (directContact ? styles.wideChatContent : styles.wideContent),
            directTimeline.rows.length > 0 && styles.directTimeline,
          ]}
          nestedScrollEnabled
          showsVerticalScrollIndicator
          persistentScrollbar={inProject && tab === "overview"}
          keyboardShouldPersistTaps="handled"
          {...directTimeline.scrollProps}
          refreshControl={pullToRefresh.enabled ? <RefreshControl refreshing={pullToRefresh.refreshing} onRefresh={() => void pullToRefresh.onRefresh()} colors={[colors.primary]} tintColor={colors.primary} /> : undefined}
        >
          <ErrorBanner message={error} onDismiss={onClearError} />
          {mainView === "myTasks" && (
            <MyTasksScreen session={myTasksSession} onOpenTask={(task) => openPersonalTask(task, "myTasks")}
              onScrollToSection={(y) => contentScroll.current?.scrollTo({ y, animated: true })}
              onRegisterRefresh={pullToRefresh.registerScreenRefresh} />
          )}
          {mainView === "calendar" && (
            <FeedNotice
              subject={uiCopy("lịch")}
              status={calendarController.calendarStatus}
              onRetry={refreshCalendar}
            />
          )}
          {mainView === "calendar" && calendarController.calendarStatus.ready && (
            <CalendarPanel
              scope={calendarController.calendarScope}
              onScopeChange={calendarController.setCalendarScope}
              onRefresh={refreshCalendar}
              initialEvent={calendarController.pendingCalendarEvent}
              initialMode={appPreferences.calendarMode}
              session={calendarSession}
              renderHeader={(title, onPressTitle) => <Header title={title} onPressTitle={onPressTitle} embedded
                onOpenSearch={() => setSearchOpen(true)}
                hasUnreadNotifications={hasUnreadNotifications} onOpenNotifications={openNotifications}
                userName={user.name} onOpenAccount={() => openAccountPage("home")} />}
              onOpenAssistant={() => assistant.onScope(null)}
              onInitialEventHandled={() => calendarController.setPendingCalendarEvent(null)}
              tasks={calendarController.calendarTasks}
              events={calendarController.calendarEvents}
              projects={projectsController.projects}
              defaultReminderOffsets={[reminderController.eventOffset]}
              onRegisterAdd={registerCalendarAdd}
              onSaveEvent={calendarController.saveCalendarEvent}
              onDeleteEvent={calendarController.deleteCalendarEvent}
              onOpenTask={(task) => openPersonalTask(task, "calendar")}
              onOpenProjectEvent={(event) =>
                runAction(() => onOpenCalendarEvent(event))
              }
              onError={onError}
            />
          )}
          {(mainView === "projects" || mainView === "project") && projectListScreen}
          {mainView === "messages" && !directContact && (
            <SegmentedControl
              label={uiCopy("Loại cuộc trò chuyện")}
              options={chatSections}
              unreadOptions={unreadSections}
              value={chatSection}
              onChange={(section) => {
                setChatSection(section);
                if (section === "projects") void refreshProjects();
              }}
            />
          )}
          {mainView === "messages" && chatSection === "projects" && (
            <FeedNotice subject={uiCopy("kênh dự án")} status={projectsController.projectStatus} onRetry={refreshProjects} />
          )}
          {mainView === "messages" && chatSection === "projects" && projectsController.projectStatus.ready && (
            <ProjectChatDirectory
              projects={projectsController.projects}
              unreadProjectIds={unreadChats.projects}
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
              selectedMessages={directTimeline.rows}
              unreadDirectIds={unreadChats.direct}
              canMarkRead={directTimeline.following && !chatController.directInfoVisible && !searchOpen}
              onMarkVisible={chatController.markVisible}
              opening={chatController.directOpening}
              onSearchChange={chatController.changeChatSearch}
              onSearch={() => void chatController.searchDirectUsers()}
              onRefreshContacts={() => runAction(chatController.loadDirectConversations)}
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
            assistantAccess={assistantAccess}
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
              onInvitationPendingChange={setHasPendingInvitations}
              onInvitationJoined={projectsController.loadProjects}
              invitationId={invitation?.id}
              filter={notificationFilter}
              onFilterChange={setNotificationFilter} onRegisterRefresh={pullToRefresh.registerScreenRefresh}
            />
          )}
        </FormScrollView>
        {mainView === "calendar" && calendarController.calendarStatus.ready && calendarAdd && <FloatingAddButton {...calendarAdd} />}
        </View>
        {directContact && (
          <DirectComposer
            contact={directContact}
            body={chatController.directMessageBody}
            blocked={chatController.blockedUserIds.includes(directContact.id)}
            onJumpToLatest={directTimeline.onJumpToLatest}
            sending={chatController.directSending}
            uploading={chatController.directUploading}
            onBodyChange={chatController.setDirectMessageBody}
            onSend={() => runAction(chatController.sendDirectMessage)}
            onAttach={() =>
              runAction(chatController.pickAndSendDirectAttachments)
            }
          />
        )}
      </WorkspaceFrame>
    </KeyboardFrame>
  )}<DayMateAssistantModal key={`assistant-${user._id}-${assistantAccess.level ?? "loading"}-${assistantAccess.direct}`} {...assistant} projects={projectsController.projects}
    onChange={async change => {
      const deleted = change.entity === "project" && change.removed;
      if (deleted && change.id === assistant.scope?.projectId) assistant.onScope(null);
      if (deleted && project?._id === change.id) onOpenProjectList();
      if (!deleted && inProject && project?._id === change.projectId) await onProjectChanged();
      else await projectsController.loadProjects();
      const feed = await calendarController.loadCalendar();
      if (reminderController.notificationsReady) {
        await reconcileEventReminders(feed.events);
        await reconcileReminders(feed.tasks, user._id, [reminderController.taskOffset]);
      }
    }}
    access={assistantAccess} onSettings={() => { assistant.onClose(); openAccountPage("settings"); }}
    onConfirmEvent={(draft) => calendarController.saveCalendarEvent(null, draft)} />
    <SearchOverlay key={`search-${user._id}`} user={user} mainView={mainView} workspaceController={workspaceController}
      projectsController={projectsController} tasksController={tasksController} runAction={runAction}
      searchOpen={searchOpen} onClose={() => setSearchOpen(false)} onOpenProject={onOpenProject}
      onSelectProjectTab={onSelectProjectTab} onOpenCalendarEvent={onOpenCalendarEvent} />
  </ChatCallProvider>;
}
