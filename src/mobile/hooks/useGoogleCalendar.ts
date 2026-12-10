import { uiCopy } from "../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import {
  completeGoogleCalendarConnection,
  disconnectGoogleCalendar,
  getGoogleCalendar,
  requestGoogleCalendarSync,
  startGoogleCalendarConnection,
  type GoogleCalendarStatus,
} from "../services/api/googleCalendar.ts";
import { errorMessage } from "../utils/errors.ts";

const callbackUrl = /^studentplanner:\/\/calendar\/google(?:\?ticket=([A-Za-z0-9_-]{43}))?$/;
const statusError = "Chưa tải được trạng thái Google Calendar.";

export function useGoogleCalendar({ userId, visible, calendarVisible, openAccount, onCalendarChanged }: {
  userId: string;
  visible: boolean;
  calendarVisible: boolean;
  openAccount: () => void;
  onCalendarChanged: () => Promise<void>;
}) {
  const [status, setStatus] = useState<GoogleCalendarStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const openAccountRef = useRef(openAccount);
  const calendarChangedRef = useRef(onCalendarChanged);
  openAccountRef.current = openAccount;
  calendarChangedRef.current = onCalendarChanged;
  const actionInProgress = useRef(false);
  const statusCheckInProgress = useRef(false);
  const foregroundSyncInProgress = useRef(false);
  const lastForegroundRequest = useRef(0);
  const statusRevision = useRef(0);
  const observedCalendarVersion = useRef("");
  const updatingCalendar = useRef(false);
  const connected = !!status?.connected && !status.requiresReconnect;
  const calendarVersion = connected ? `${status.lastSyncedAt ?? ""}/${!!status.primaryGranted}/${!!status.primaryWritable}/${!!status.tasksGranted}` : "";

  const refresh = useCallback(async ({ showError = false, foreground = false } = {}) => {
    if (actionInProgress.current || foregroundSyncInProgress.current) return;
    if (foreground) {
      const now = Date.now();
      if (now - lastForegroundRequest.current < 2_000) return;
      lastForegroundRequest.current = now;
      foregroundSyncInProgress.current = true;
    } else {
      if (statusCheckInProgress.current) return;
      statusCheckInProgress.current = true;
    }
    const revision = ++statusRevision.current;
    try {
      const updated = await (foreground ? requestGoogleCalendarSync(true) : getGoogleCalendar());
      if (revision === statusRevision.current) {
        setStatus(updated);
        setError((message) => message === statusError ? "" : message);
      }
    } catch {
      if (showError && revision === statusRevision.current)
        setError(statusError);
    } finally {
      if (foreground) foregroundSyncInProgress.current = false;
      else statusCheckInProgress.current = false;
    }
  }, []);

  const run = useCallback(async (action: () => Promise<GoogleCalendarStatus | void>) => {
    if (actionInProgress.current) return;
    actionInProgress.current = true;
    statusRevision.current += 1;
    setBusy(true);
    setError("");
    try {
      const updated = await action();
      if (updated) setStatus(updated);
    } catch (cause) {
      setError(errorMessage(cause, uiCopy("Không thể kết nối Google Calendar.")));
    } finally {
      setBusy(false);
      actionInProgress.current = false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    let handledUrl = "";
    const handle = async (url: string | null) => {
      const match = url?.match(callbackUrl);
      if (!active || !url || !match || url === handledUrl) return;
      handledUrl = url;
      openAccountRef.current();
      const ticket = match[1];
      if (ticket) {
        await run(() => completeGoogleCalendarConnection(ticket));
      } else {
        setError(uiCopy("Chưa cấp quyền Google Calendar. Bạn có thể thử kết nối lại."));
      }
    };
    const subscription = Linking.addEventListener("url", ({ url }) => void handle(url));
    const handleInitialUrl = async () => {
      try {
        await handle(await Linking.getInitialURL());
      } catch {
        // The live URL listener can still receive an OAuth callback.
      }
    };
    void handleInitialUrl();
    return () => {
      active = false;
      statusRevision.current += 1;
      subscription.remove();
    };
  }, [run, userId]);

  useEffect(() => {
    if (!visible && !calendarVisible) return;
    const onFocus = () => void refresh({ showError: visible, foreground: calendarVisible });
    if (AppState.currentState === "active" || AppState.currentState === null) onFocus();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") onFocus();
    });
    return () => subscription.remove();
  }, [refresh, visible, calendarVisible]);

  const waitingForSync = !!(status?.pending || status?.syncing);
  useEffect(() => {
    if ((!visible && !calendarVisible) || !connected) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, waitingForSync ? 1_500 : visible ? 5_000 : 15_000);
    return () => clearInterval(timer);
  }, [refresh, connected, visible, calendarVisible, waitingForSync]);

  useEffect(() => {
    if (updatingCalendar.current || calendarVersion === observedCalendarVersion.current) return;
    updatingCalendar.current = true;
    const reloadCalendar = async () => {
      try {
        await calendarChangedRef.current();
        observedCalendarVersion.current = calendarVersion;
      } catch {
        // The next status check can retry loading the feed.
      } finally {
        updatingCalendar.current = false;
      }
    };
    void reloadCalendar();
  }, [calendarVersion, status]);

  return {
    status,
    busy,
    error,
    refresh: () => run(getGoogleCalendar),
    connect: (writePrimary = !!status?.primaryWritable, readTasks = !!status?.tasksGranted) => run(async () => {
      const { url } = await startGoogleCalendarConnection(writePrimary, readTasks);
      await Linking.openURL(url);
    }),
    sync: () => run(requestGoogleCalendarSync),
    disconnect: () => run(disconnectGoogleCalendar),
  };
}
