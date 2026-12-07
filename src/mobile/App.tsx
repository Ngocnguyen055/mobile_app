import React, { useEffect, useRef, useState } from "react";
import { ScrollView } from "react-native";
import * as Notifications from "expo-notifications";
import {
  reconcileEventReminders,
  reconcileReminders,
} from "./services/local.ts";
import AuthScreen from "./screens/AuthScreen.tsx";
import { type MainView, type ProjectTab } from "./types/index.ts";
import AppRouter from "./screens/AppRouter.tsx";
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
  const [error, setError] = useState("");
  const [mainView, setCurrentView] = useState<MainView>("calendar");
  const [appPreferences, setAppPreferences] = useState(defaultAppPreferences);
  const preferenceSave = useRef(Promise.resolve());
  const lastProjectsView = useRef<"projects" | "project">("projects");
  const setMainView = (view: MainView) => {
    if (view === "projects" || view === "project") lastProjectsView.current = view;
    setCurrentView(view);
  };
  const { user, loading, authMode, setAuthMode, auth, clearAuth } = useAuth({
    onAuthenticated: async () => {
      const preferences = await loadAppPreferences().catch(() => defaultAppPreferences);
      setAppPreferences(preferences);
      lastProjectsView.current = "projects";
      setMainView(preferences.startView);
    },
  });

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [tab, setTab] = useState<ProjectTab>("tasks");

  const projectsController = useProjects({
    onOpenProject: (projectId) => loadProject(projectId),
  });
  const workspaceController = useProjectWorkspace({
    currentUserId: user?._id,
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
    onReloadCalendar: () => loadCalendar(),
  });
  const chatController = useChat({ user, projectRef, onError: setError });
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
      else throw new Error("Mục được nhắc không còn trong lịch của bạn.");
    });
  };
  useEffect(() => {
    if (!userId) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => openReminder.current(response));
    const response = Notifications.getLastNotificationResponse();
    if (response) openReminder.current(response);
    return () => subscription.remove();
  }, [userId]);

  if (loading || (user && !reminderController.preferencesReady))
    return <LoadingScreen />;
  if (!user)
    return (
      <AuthScreen
        mode={authMode}
        error={error}
        onClearError={() => setError("")}
        onModeChange={setAuthMode}
        onSubmit={(credentials) =>
          run(() => auth({ mode: authMode, ...credentials }))
        }
      />
    );

  const changeAppPreference = <Key extends keyof AppPreferences>(key: Key, value: AppPreferences[Key]) => {
    const save = preferenceSave.current.catch(() => undefined).then(async () => {
      await saveAppPreference(key, value);
      setAppPreferences((current) => ({ ...current, [key]: value }));
    });
    preferenceSave.current = save;
    return save;
  };

  return (
    <AppRouter
      user={user}
      appPreferences={appPreferences}
      onAppPreferenceChange={changeAppPreference}
      mainView={mainView}
      tab={tab}
      drawerVisible={drawerVisible}
      error={error}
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
      onLogout={logout}
    />
  );
}
