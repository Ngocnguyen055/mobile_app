import { useEffect, useRef, useState } from "react";
import { Linking, ScrollView } from "react-native";
import * as Notifications from "expo-notifications";
import {
  reconcileEventReminders,
  reconcileReminders,
} from "./services/local.ts";
import AuthScreen from "./screens/AuthScreen.tsx";
import { type MainView, type ProjectTab } from "./types/index.ts";
import AppRouter from "./screens/AppRouter.tsx";
import { LanguageContext, setUiLanguage, uiCopy } from "./services/language.ts";
import AttachmentPreview, { type PreviewFile } from "./components/ui/AttachmentPreview.tsx";
import { useChat } from "./hooks/useChat.ts";
import { useAuth } from "./hooks/useAuth.ts";
import { useReminders } from "./hooks/useReminders.ts";
import { useTasks } from "./hooks/useTasks.ts";
import { useCalendarEvents } from "./hooks/useCalendarEvents.ts";
import { useProjects } from "./hooks/useProjects.ts";
import { useProjectWorkspace } from "./hooks/useProjectWorkspace.ts";
import { useProjectCoordinator } from "./hooks/useProjectCoordinator.ts";
import { useAppLifecycle } from "./hooks/useAppLifecycle.ts";
import { useAppActions } from "./hooks/useAppActions.ts";
import LoadingScreen from "./components/ui/LoadingScreen.tsx";
import DialogProvider, { useDialog } from "./components/ui/DialogProvider.tsx";
import { defaultAppPreferences, loadAppPreferences, saveAppPreference, type AppPreferences } from "./services/appPreferences.ts";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function App() {
  return <DialogProvider><DayMateApp /></DialogProvider>;
}

function DayMateApp() {
  const { clear: clearDialogs } = useDialog();
  const [error, setError] = useState("");
  const [invitation, setInvitation] = useState<{ id: string } | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const [mainView, setCurrentView] = useState<MainView>("calendar");
  const [appPreferences, setAppPreferences] = useState(defaultAppPreferences);
  const [languageReady, setLanguageReady] = useState(false);
  const preferenceSave = useRef(Promise.resolve());
  const loggingOut = useRef(false);
  useEffect(() => {
    let active = true;
    void loadAppPreferences().catch(() => defaultAppPreferences).then((preferences) => {
      if (!active) return;
      setUiLanguage(preferences.language);
      setAppPreferences(preferences);
      setLanguageReady(true);
    });
    return () => { active = false; };
  }, []);
  const lastProjectsView = useRef<"projects" | "project">("projects");
  const setMainView = (view: MainView) => {
    if (view === "projects" || view === "project") lastProjectsView.current = view;
    setCurrentView(view);
  };
  const { user, loading, authMode, setAuthMode, auth, clearAuth } = useAuth({
    onAuthenticated: async () => {
      const preferences = await loadAppPreferences().catch(() => defaultAppPreferences);
      setUiLanguage(preferences.language);
      setAppPreferences(preferences);
      lastProjectsView.current = "projects";
      setMainView(preferences.startView);
    },
  });

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [tab, setTab] = useState<ProjectTab>("overview");

  const projectsController = useProjects({
    onOpenProject: (projectId) => loadProject(projectId),
  });
  const workspaceController = useProjectWorkspace({
    currentUserId: user?._id,
    onPreviewFile: setPreviewFile,
  });
  const { project, projectRef } = workspaceController;
  const calendarController = useCalendarEvents({
    projectId: project?._id,
    onError: setError,
    onReloadProject: (projectId) => loadProject(projectId, false),
  });
  const { loadCalendar } = calendarController;
  const reminderController = useReminders({
    userId: user?._id,
    onError: setError,
    onRefresh: async (taskOffset, isCurrent) => {
      if (!user) return;
      const feed = await loadCalendar();
      if (!isCurrent()) return;
      await reconcileReminders(feed.tasks, user._id, [taskOffset]);
      if (isCurrent()) await reconcileEventReminders(feed.events);
    },
  });
  const contentScroll = useRef<ScrollView | null>(null);
  const tasksController = useTasks({
    project,
    projectRef,
    currentUserId: user?._id,
    reminderOffsets: [reminderController.taskOffset],
    contentScroll,
    onError: setError,
    onTabChange: setTab,
    onReloadProject: (projectId, open) => loadProject(projectId, open),
    onOpenTaskWorkspace: (projectId, taskId) => loadWorkspace(projectId, true, taskId),
    onReloadCalendar: () => loadCalendar(),
  });
  const chatController = useChat({ user, projectRef, onError: setError, onPreviewFile: setPreviewFile });
  const projectCoordinator = useProjectCoordinator({
    projectsController,
    workspaceController,
    calendarController,
    tasksController,
    chatController,
    onOpenProjectView: () => setMainView("project"),
    onOpenPersonalCalendar: () => {
      calendarController.setCalendarScope("all");
      setMainView("calendar");
    },
    onSelectProjectTab: setTab,
  });
  const {
    loadProject,
    loadWorkspace,
    projectChanged,
    openEventFromCalendar,
    openNotification,
  } = projectCoordinator;
  const { run, logout, selectMainView, openProjectList, selectProjectTab } =
    useAppActions({
      projectsController,
      workspaceController,
      calendarController,
      reminderController,
      tasksController,
      chatController,
      lastProjectsView,
      clearAuth,
      setError,
      setMainView,
      setTab,
      setDrawerVisible,
    });

  useEffect(() => {
    const readLink = (url: string | null) => {
      const id = url?.match(/^studentplanner:\/\/project-invitations\/([a-f\d]{24})\/?$/i)?.[1];
      if (id) setInvitation({ id: id.toLowerCase() });
    };
    const subscription = Linking.addEventListener("url", ({ url }) => readLink(url));
    void Linking.getInitialURL().then(readLink).catch(() => {});
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (user && invitation) setMainView("notifications");
  }, [user?._id, invitation]);

  useAppLifecycle({
    user,
    mainView,
    tab,
    projectId: project?._id,
    chatController,
    projectCoordinator,
    runAction: (action) => void run(action),
    onError: setError,
  });

  const userId = user?._id;
  const latestUserId = useRef(userId);
  latestUserId.current = userId;
  const openReminder = useRef<(response: Notifications.NotificationResponse) => void>(() => undefined);
  openReminder.current = (response) => {
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const { taskId, eventId } = response.notification.request.content.data;
    if (typeof taskId !== "string" && typeof eventId !== "string") return;
    Notifications.clearLastNotificationResponse();
    void run(async () => {
      const feed = await loadCalendar();
      if (latestUserId.current !== userId) return;
      const task = feed.tasks.find((item) => item._id === taskId);
      const event = feed.events.find((item) => item._id === eventId);
      if (task) await tasksController.openTaskFromCalendar(task);
      else if (event) await openEventFromCalendar(event);
      else throw new Error(uiCopy("Mục được nhắc không còn trong lịch của bạn."));
    });
  };
  useEffect(() => {
    if (!userId) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => openReminder.current(response));
    const response = Notifications.getLastNotificationResponse();
    if (response) openReminder.current(response);
    return () => subscription.remove();
  }, [userId]);

  if (!languageReady || loading || (user && !reminderController.preferencesReady))
    return <LanguageContext.Provider value={appPreferences.language}><LoadingScreen /></LanguageContext.Provider>;
  if (!user)
    return (
      <LanguageContext.Provider value={appPreferences.language}>
      <AuthScreen
        mode={authMode}
        error={error}
        onClearError={() => setError("")}
        onModeChange={setAuthMode}
        onSubmit={(credentials) =>
          run(() => auth({ mode: authMode, ...credentials }))
        }
      />
      </LanguageContext.Provider>
    );

  const changeAppPreference = <Key extends keyof AppPreferences>(key: Key, value: AppPreferences[Key]) => {
    const save = preferenceSave.current.catch(() => undefined).then(async () => {
      await saveAppPreference(key, value);
      if (key === "language" && (value === "en" || value === "vi")) setUiLanguage(value);
      setAppPreferences((current) => ({ ...current, [key]: value }));
    });
    preferenceSave.current = save;
    return save;
  };

  return (
    <LanguageContext.Provider value={appPreferences.language}>
    <AppRouter
      user={user}
      appPreferences={appPreferences}
      onAppPreferenceChange={changeAppPreference}
      mainView={mainView}
      tab={tab}
      drawerVisible={drawerVisible}
      error={error}
      invitation={invitation}
      contentScroll={contentScroll}
      projectsController={projectsController}
      workspaceController={workspaceController}
      calendarController={calendarController}
      reminderController={reminderController}
      tasksController={tasksController}
      chatController={chatController}
      runAction={(action) => void run(action)}
      onSelectMainView={selectMainView}
      onOpenProjectList={openProjectList}
      onSelectProjectTab={selectProjectTab}
      onDrawerVisibleChange={setDrawerVisible}
      onClearError={() => setError("")}
      onError={setError}
      onOpenProject={(projectId) => loadProject(projectId)}
      onProjectChanged={projectChanged}
      onOpenCalendarEvent={openEventFromCalendar}
      onOpenNotification={openNotification}
      onLogout={async () => {
        if (loggingOut.current) return;
        loggingOut.current = true;
        await run(async () => {
          await logout();
          clearDialogs();
          setPreviewFile(null);
          setInvitation(null);
        }).finally(() => { loggingOut.current = false; });
      }}
    />
    {previewFile?.userId === user._id && <AttachmentPreview key={previewFile.uri} file={previewFile} onClose={() => setPreviewFile(null)} />}
    </LanguageContext.Provider>
  );
}
