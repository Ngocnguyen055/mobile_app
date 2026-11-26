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

describe("mobile reminder preferences", () => {
  beforeEach(() => stored.clear());

  it("defaults both reminders to the scheduled time on a fresh install", async () => {
    expect(await loadReminderPreferences()).toEqual({ task: 0, event: 0 });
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
