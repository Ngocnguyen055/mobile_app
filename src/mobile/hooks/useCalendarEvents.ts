import { uiCopy } from "../services/language.ts";
import { useRef, useState } from "react";
import { getCalendar, putCalendarEvent, removeCalendarEvent } from "../services/api.ts";
import { changeImportedGoogleEvent } from "../services/api/googleCalendar.ts";

import {
  calendarProjectId,
  type CalendarScope,
} from "../domain/calendarPolicy.ts";
import { cancelEventReminder, syncEventReminder } from "../services/local.ts";
import type { CalendarEvent, CalendarFeed, Task } from "../types/api.ts";
import { initialFeedStatus, type EventDraft } from "../types/index.ts";

type UseCalendarEventsOptions = {
  projectId?: string;
  onError: (message: string) => void;
  onReloadProject: (projectId: string) => Promise<unknown>;
};

export function useCalendarEvents({
  projectId,
  onError,
  onReloadProject,
}: UseCalendarEventsOptions) {
  const [calendarTasks, setCalendarTasks] = useState<Task[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarScope, setCalendarScope] = useState<CalendarScope>("all");
  const [pendingCalendarEvent, setPendingCalendarEvent] =
    useState<CalendarEvent | null>(null);
  const loadRevision = useRef(0);
  const [calendarStatus, setCalendarStatus] = useState(initialFeedStatus);

  const setCalendarFeed = (feed: CalendarFeed) => {
    setCalendarTasks(feed.tasks);
    setCalendarEvents(feed.events);
  };

  const loadCalendar = async (background = false) => {
    const revision = ++loadRevision.current;
    if (!background) setCalendarStatus((current) => ({ ...current, refreshing: true, failed: false }));
    try {
      const feed = await getCalendar();
      if (revision === loadRevision.current) {
        setCalendarFeed(feed);
        setCalendarStatus({ ready: true, refreshing: false, failed: false });
      }
      return feed;
    } catch (error) {
      if (revision === loadRevision.current)
        setCalendarStatus((current) => ({
          ...current, refreshing: false, failed: !background || current.failed || !current.ready,
        }));
      throw error;
    }
  };

  const resetCalendar = () => {
    loadRevision.current += 1;
    setCalendarStatus(initialFeedStatus);
    setCalendarTasks([]);
    setCalendarEvents([]);
    setCalendarScope("all");
    setPendingCalendarEvent(null);
  };

  const updateImportedEvent = (id: string, event: CalendarEvent | null) => {
    // Older calendar reads may contain the version from before this change.
    loadRevision.current += 1;
    setCalendarEvents((current) => current.flatMap((row) => row._id === id ? (event ? [event] : []) : [row]));
    setCalendarStatus((current) => ({ ...current, refreshing: false }));
  };

  const saveCalendarEvent = async (
    current: CalendarEvent | null,
    draft: EventDraft,
  ) => {
    if (current?.source === "google") {
      const { event } = await changeImportedGoogleEvent(current._id, current.googleRevision, draft);
      updateImportedEvent(current._id, event);
      return;
    }
    const saved = await putCalendarEvent(current?._id || null, draft);
    let warning = "";
    // The server sends project deadline notices. Device reminders follow the calendar feed.
    if (saved.kind !== "project_deadline" && current?.kind !== "project_deadline") {
      try {
        await syncEventReminder(saved);
      } catch (caught) {
        warning = uiCopy("Sự kiện đã lưu nhưng chưa đặt được nhắc hẹn: {0}", String(caught));
      }
    }
    try {
      await loadCalendar();
    } catch (caught) {
      warning ||= uiCopy("Sự kiện đã lưu nhưng chưa tải lại được lịch: {0}", String(caught));
    }
    const savedProjectId = calendarProjectId(saved.project) || draft.projectId;
    if (projectId && savedProjectId === projectId) {
      try {
        await onReloadProject(projectId);
      } catch (caught) {
        warning ||= uiCopy("Sự kiện đã lưu nhưng chưa tải lại được dự án: {0}", String(caught));
      }
    }
    if (warning) onError(warning);
  };

  const deleteCalendarEvent = async (event: CalendarEvent) => {
    if (event.source === "google") {
      await changeImportedGoogleEvent(event._id, event.googleRevision);
      updateImportedEvent(event._id, null);
      return;
    }
    await removeCalendarEvent(event._id);
    let warning = "";
    if (event.kind !== "project_deadline") {
      try {
        await cancelEventReminder(event._id);
      } catch (caught) {
        warning = uiCopy("Sự kiện đã xóa nhưng chưa hủy được nhắc hẹn: {0}", String(caught));
      }
    }
    try {
      await loadCalendar();
    } catch (caught) {
      warning ||= uiCopy("Sự kiện đã xóa nhưng chưa tải lại được lịch: {0}", String(caught));
    }
    if (projectId && calendarProjectId(event.project) === projectId) {
      try {
        await onReloadProject(projectId);
      } catch (caught) {
        warning ||= uiCopy("Sự kiện đã xóa nhưng chưa tải lại được dự án: {0}", String(caught));
      }
    }
    if (warning) onError(warning);
  };

  return {
    calendarStatus,
    calendarTasks,
    calendarEvents,
    calendarScope,
    setCalendarScope,
    pendingCalendarEvent,
    setPendingCalendarEvent,
    loadCalendar,
    resetCalendar,
    saveCalendarEvent,
    deleteCalendarEvent,
  };
}
