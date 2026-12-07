import * as SecureStore from "expo-secure-store";
import { REMINDER_OFFSETS, type ReminderOffset } from "./reminders.ts";

const preferenceKeys = {
  task: "task-reminder-offset",
  event: "event-reminder-offset",
};

export type ReminderPreferences = Record<keyof typeof preferenceKeys, ReminderOffset>;

export const defaultReminderPreferences: ReminderPreferences = { task: 3600000, event: 0 };

function parseLegacyOffset(saved: string | null): ReminderOffset | undefined {
  if (saved) {
    try {
      const offsets: unknown = JSON.parse(saved);
      if (Array.isArray(offsets)) {
        return offsets.find((offset): offset is ReminderOffset =>
          REMINDER_OFFSETS.some((allowed) => allowed === offset),
        );
      }
    } catch {
      // A malformed legacy preference falls back to the default.
    }
  }
  return undefined;
}

async function loadOffset(kind: keyof ReminderPreferences) {
  const saved = await SecureStore.getItemAsync(preferenceKeys[kind]);
  return REMINDER_OFFSETS.find((offset) => String(offset) === saved);
}

export async function loadReminderPreferences(): Promise<ReminderPreferences> {
  const [task, event] = await Promise.all([loadOffset("task"), loadOffset("event")]);
  if (task !== undefined && event !== undefined) return { task, event };

  const legacy = parseLegacyOffset(await SecureStore.getItemAsync("reminder-offsets"));
  return { task: task ?? legacy ?? defaultReminderPreferences.task, event: event ?? legacy ?? defaultReminderPreferences.event };
}

export function saveReminderPreference(kind: keyof ReminderPreferences, offset: ReminderOffset) {
  return SecureStore.setItemAsync(preferenceKeys[kind], String(offset));
}
