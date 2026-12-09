import { beforeEach, describe, expect, it, vi } from "vitest";

const stored = vi.hoisted(() => new Map<string, string>());

vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => stored.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    stored.set(key, value);
  },
}));

vi.mock("expo-notifications", () => ({}));
vi.mock("../src/mobile/services/storage/database.ts", () => ({}));

import {
  loadReminderPreferences,
  saveReminderPreference,
} from "../src/mobile/services/reminderPreferences.ts";
import { loadAppPreferences, saveAppPreference } from "../src/mobile/services/appPreferences.ts";

describe("mobile reminder preferences", () => {
  beforeEach(() => stored.clear());

  it("defaults to an hour before a task and the scheduled time for an event", async () => {
    expect(await loadReminderPreferences()).toEqual({ task: 3_600_000, event: 0 });
  });

  it("uses the shared legacy preference until each new setting is changed", async () => {
    stored.set("reminder-offsets", "[12345,3600000]");

    expect(await loadReminderPreferences()).toEqual({
      task: 3_600_000,
      event: 3_600_000,
    });

    await saveReminderPreference("event", 0);
    expect(await loadReminderPreferences()).toEqual({ task: 3_600_000, event: 0 });

    await saveReminderPreference("task", 300_000);
    expect(await loadReminderPreferences()).toEqual({ task: 300_000, event: 0 });
  });

  it("keeps a saved task preference if the legacy data is invalid", async () => {
    stored.set("reminder-offsets", "{");
    await saveReminderPreference("task", 1_800_000);

    expect(await loadReminderPreferences()).toEqual({ task: 1_800_000, event: 0 });
  });
});

describe("mobile app preferences", () => {
  beforeEach(() => stored.clear());

  it("keeps the existing start view and calendar mode on fresh installs", async () => {
    expect(await loadAppPreferences()).toEqual({ startView: "calendar", calendarMode: "month", language: "vi" });
  });

  it("persists the start view and calendar mode independently", async () => {
    await saveAppPreference("startView", "myTasks");
    await saveAppPreference("calendarMode", "week");
    await saveAppPreference("startView", "projects");
    await saveAppPreference("language", "en");
    expect(await loadAppPreferences()).toEqual({ startView: "projects", calendarMode: "week", language: "en" });
  });

  it("uses the default for an unsupported start view and keeps a valid calendar mode", async () => {
    stored.set("app-start-view", "project");
    await saveAppPreference("calendarMode", "day");
    expect(await loadAppPreferences()).toEqual({ startView: "calendar", calendarMode: "day", language: "vi" });
  });
});
