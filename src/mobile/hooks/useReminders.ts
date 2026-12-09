import { uiCopy } from "../services/language.ts";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";

import { REMINDER_CHANNEL_ID, type ReminderOffset } from "../services/local.ts";
import {
  defaultReminderPreferences,
  loadReminderPreferences,
  saveReminderPreference,
  type ReminderPreferences,
} from "../services/reminderPreferences.ts";

type UseRemindersOptions = {
  userId?: string;
  onRefresh: (taskOffset: ReminderOffset, isCurrent: () => boolean) => Promise<void>;
  onError: (message: string) => void;
};

export function useReminders({
  userId,
  onRefresh,
  onError,
}: UseRemindersOptions) {
  const [preferences, setPreferences] = useState<ReminderPreferences | null>(null);
  const [notificationsReady, setNotificationsReady] = useState<boolean | null>(null);
  const refreshRef = useRef(onRefresh);
  const pendingRefresh = useRef(Promise.resolve());
  const refreshGeneration = useRef(0);
  const pendingSave = useRef(Promise.resolve());
  refreshRef.current = onRefresh;
  const preferencesReady = preferences !== null;
  const { task: taskOffset, event: eventOffset } =
    preferences ?? defaultReminderPreferences;

  useEffect(() => {
    void loadReminderPreferences().then(setPreferences).catch((caught) => {
      setPreferences(defaultReminderPreferences);
      onError(uiCopy("Nhắc nhở: {0}", String(caught)));
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const checkPermission = async (request: boolean) => {
      try {
        if (request && Platform.OS === "android")
          await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
            name: uiCopy("Nhắc lịch và deadline"),
            importance: Notifications.AndroidImportance.HIGH,
          });
        const current = await Notifications.getPermissionsAsync();
        const permission = request && !current.granted
          ? await Notifications.requestPermissionsAsync()
          : current;
        if (!active) return;
        setNotificationsReady(permission.granted);
      } catch (caught) {
        if (!active) return;
        setNotificationsReady(false);
        onError(uiCopy("Không thể chuẩn bị nhắc hẹn: {0}", String(caught)));
      }
    };
    const initialCheck = checkPermission(true);
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") {
        void initialCheck.then(() => {
          if (active) return checkPermission(false);
        });
      }
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !preferencesReady || !notificationsReady) return;
    let active = true;
    const generation = refreshGeneration.current;
    const isCurrent = () => active && generation === refreshGeneration.current;
    let queued = false;
    const refresh = () => {
      if (queued || generation !== refreshGeneration.current) return;
      queued = true;
      pendingRefresh.current = pendingRefresh.current
        .then(async () => {
          if (isCurrent()) await refreshRef.current(taskOffset, isCurrent);
        })
        .catch((caught) => {
          if (isCurrent()) onError(uiCopy("Nhắc nhở: {0}", String(caught)));
        })
        .finally(() => {
          queued = false;
        });
    };
    refresh();
    const timer = setInterval(refresh, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [userId, taskOffset, preferencesReady, notificationsReady]);

  const setReminderPreference = (
    kind: keyof ReminderPreferences,
    offset: ReminderOffset,
  ) => {
    const save = pendingSave.current.catch(() => undefined).then(async () => {
      await saveReminderPreference(kind, offset);
      setPreferences((current) => ({
        ...(current ?? defaultReminderPreferences),
        [kind]: offset,
      }));
    });
    pendingSave.current = save;
    return save;
  };

  const resetReminders = () => {
    refreshGeneration.current += 1;
    setNotificationsReady(null);
  };

  return {
    taskOffset,
    eventOffset,
    preferencesReady,
    notificationsReady,
    setReminderPreference,
    resetReminders,
  };
}
