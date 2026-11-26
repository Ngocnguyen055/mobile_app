import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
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
  onRefresh: (taskOffset: ReminderOffset) => Promise<void>;
  onError: (message: string) => void;
};

export function useReminders({
  userId,
  onRefresh,
  onError,
}: UseRemindersOptions) {
  const [preferences, setPreferences] = useState<ReminderPreferences | null>(null);
  const [notificationsReady, setNotificationsReady] = useState(false);
  const refreshRef = useRef(onRefresh);
  const pendingRefresh = useRef(Promise.resolve());
  const pendingSave = useRef(Promise.resolve());
  refreshRef.current = onRefresh;
  const preferencesReady = preferences !== null;
  const { task: taskOffset, event: eventOffset } =
    preferences ?? defaultReminderPreferences;

  useEffect(() => {
    void loadReminderPreferences().then(setPreferences).catch((caught) => {
      setPreferences(defaultReminderPreferences);
      onError(`Nhắc nhở: ${String(caught)}`);
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      try {
        if (Platform.OS === "android")
          await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
            name: "Nhắc lịch và deadline",
            importance: Notifications.AndroidImportance.HIGH,
          });
        const current = await Notifications.getPermissionsAsync();
        const permission = current.granted
          ? current
          : await Notifications.requestPermissionsAsync();
        if (!active) return;
        if (!permission.granted) {
          setNotificationsReady(false);
          onError(
            "Bạn chưa cấp quyền thông báo. Lịch vẫn được lưu nhưng nhắc hẹn sẽ chưa hoạt động.",
          );
          return;
        }
        setNotificationsReady(true);
      } catch (caught) {
        if (!active) return;
        setNotificationsReady(false);
        onError(`Không thể chuẩn bị nhắc hẹn: ${String(caught)}`);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !preferencesReady || !notificationsReady) return;
    let active = true;
    let queued = false;
    const refresh = () => {
      if (queued) return;
      queued = true;
      pendingRefresh.current = pendingRefresh.current
        .then(async () => {
          if (active) await refreshRef.current(taskOffset);
        })
        .catch((caught) => {
          if (active) onError(`Nhắc nhở: ${String(caught)}`);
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
    setNotificationsReady(false);
  };

  return {
    taskOffset,
    eventOffset,
    preferencesReady,
    setReminderPreference,
    resetReminders,
  };
}
