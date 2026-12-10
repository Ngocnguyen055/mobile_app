import { uiCopy } from "../services/language.ts";
import { useEffect, useRef, useState } from "react";
import type { ReminderOffset } from "../services/local.ts";
import type { CalendarEvent, CalendarEventKind } from "../types/api.ts";
import type { EventDraft } from "../types/index.ts";
import {
  eventEndOneHourAfter,
  formatViDate,
  parseViDateTime,
  toViDateTimeInput
} from "../utils/calendar.ts";
import { errorMessage } from "../utils/errors.ts";

type Options = {
  selectedDay: Date;
  onSelectedDayChange: (day: Date) => void;
  fixedProjectId?: string;
  readOnly: boolean;
  canManageEvents: boolean;
  canCreateEvent: boolean;
  initialEvent?: CalendarEvent | null;
  defaultReminderOffsets: ReminderOffset[];
  onInitialEventHandled?: () => void;
  onSaveEvent: (event: CalendarEvent | null, draft: EventDraft) => Promise<void>;
};
export function useCalendarEventEditor({
  selectedDay,
  onSelectedDayChange: setSelectedDay,
  fixedProjectId,
  readOnly,
  canManageEvents,
  canCreateEvent,
  initialEvent,
  defaultReminderOffsets,
  onInitialEventHandled,
  onSaveEvent,
}: Options) {
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAtValue] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [note, setNote] = useState("");
  const [location, setLocation] = useState("");
  const [kind, setKindValue] = useState<CalendarEventKind>("event");
  const submitting = useRef(false);
  const setKind = (value: CalendarEventKind) => {
    setKindValue(value);
    if (value === "project_deadline") {
      setAllDay(false);
      if (!editing && kind === "event") setEventOffsets([86400000]);
    }
  };
  const [eventOffsets, setEventOffsets] = useState<ReminderOffset[]>(
    defaultReminderOffsets,
  );
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState("");

  const resetEditor = () => {
    setEditing(null);
    setEditorVisible(false);
    setTitle("");
    setStartsAtValue("");
    setEndsAt("");
    setAllDay(false);
    setNote("");
    setLocation("");
    setKindValue("event");
    setEventOffsets(defaultReminderOffsets);
    setEditorError("");
  };

  const beginNew = () => {
    if (readOnly || !canCreateEvent || !canManageEvents) return;
    const day = formatViDate(selectedDay);
    const start = parseViDateTime(`${day} 09:00`);
    const end = parseViDateTime(`${day} 10:00`);
    setEditing(null);
    setTitle("");
    setStartsAtValue(toViDateTimeInput(start));
    setEndsAt(toViDateTimeInput(end));
    setAllDay(false);
    setNote("");
    setLocation("");
    setKindValue("event");
    setEventOffsets(defaultReminderOffsets.slice(0, 1));
    setEditorError("");
    setEditorVisible(true);
  };

  const beginEdit = (event: CalendarEvent) => {
    if (readOnly || !canManageEvents || (event.source === "google" && !event.googleRevision)) return;
    setEditing(event);
    setTitle(event.title);
    setStartsAtValue(toViDateTimeInput(event.startsAt));
    setEndsAt(toViDateTimeInput(event.endsAt));
    setAllDay(!!event.allDay);
    setNote(event.note ?? "");
    setLocation(event.location ?? "");
    setKindValue(event.kind ?? "event");
    setEventOffsets((event.reminderOffsets ?? []) as ReminderOffset[]);
    setEditorError("");
    setEditorVisible(true);
  };

  useEffect(() => {
    if (!initialEvent) return;
    setSelectedDay(new Date(initialEvent.startsAt));
    onInitialEventHandled?.();
  }, [initialEvent?._id]);

  const setStartsAt = (value: string) => {
    setStartsAtValue(value);
    if (editing) return;
    try {
      setEndsAt(eventEndOneHourAfter(value));
    } catch {
      /* Keep the current end while a date-time value is incomplete. */
    }
  };

  const submit = async () => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      if (readOnly || !canManageEvents)
        throw new Error(uiCopy("Lịch dự án này chỉ được xem."));
      setEditorError("");
      let start = parseViDateTime(startsAt);
      let end = kind === "project_deadline" ? new Date(+start + 1) : parseViDateTime(endsAt);
      if (allDay) {
        start = parseViDateTime(`${formatViDate(start)} 00:00`);
        end = parseViDateTime(`${formatViDate(end)} 00:00`);
        if (end <= start && formatViDate(end) === formatViDate(start))
          end = new Date(start.getTime() + 86400000);
      }
      if (!title.trim())
        throw new Error(uiCopy("Nội dung sự kiện không được để trống."));
      if (end <= start)
        throw new Error(uiCopy("Thời gian kết thúc phải sau thời gian bắt đầu."));
      setSaving(true);
      const place = kind === "event" ? location.trim() : "";
      await onSaveEvent(editing, {
        title: title.trim(),
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        allDay,
        reminderOffsets: eventOffsets,
        kind,
        note: note.trim(),
        ...(place !== (editing?.location ?? "") && { location: place }),
        projectId: fixedProjectId || null,
      });
      setSelectedDay(start);
      resetEditor();
    } catch (error) {
      setEditorError(errorMessage(error));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const closeEditor = () => {
    if (!saving) resetEditor();
  };

  return {
    editing,
    inProject: !!fixedProjectId,
    kind,
    setKind,
    note,
    setNote,
    location,
    setLocation,
    editorVisible,
    title,
    setTitle,
    startsAt,
    setStartsAt,
    endsAt,
    setEndsAt,
    allDay,
    setAllDay,
    eventOffsets,
    setEventOffsets,
    saving,
    editorError,
    beginNew,
    beginEdit,
    submit,
    closeEditor,
  };
}
