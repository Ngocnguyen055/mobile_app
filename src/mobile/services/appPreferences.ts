import * as SecureStore from "expo-secure-store";
import type { AppLanguage } from "./language.ts";
import type { MainView } from "../types/index.ts";
import type { CalendarMode } from "../utils/calendar.ts";

export const startViewOptions = [
  ["calendar", "Lịch"],
  ["myTasks", "Việc của tôi"],
  ["projects", "Dự án"],
] as const satisfies ReadonlyArray<readonly [MainView, string]>;

export const calendarModeOptions = [
  ["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["year", "Năm"],
] as const satisfies ReadonlyArray<readonly [CalendarMode, string]>;

export type AppPreferences = {
  startView: (typeof startViewOptions)[number][0];
  calendarMode: CalendarMode;
  language: AppLanguage;
};

export const defaultAppPreferences: AppPreferences = { startView: "calendar", calendarMode: "month", language: "vi" };

const preferenceKeys = {
  startView: "app-start-view",
  language: "app-language",
  calendarMode: "app-calendar-mode",
} satisfies Record<keyof AppPreferences, string>;

export async function loadAppPreferences(): Promise<AppPreferences> {
  const [startView, calendarMode, language] = await Promise.all([
    SecureStore.getItemAsync(preferenceKeys.startView),
    SecureStore.getItemAsync(preferenceKeys.calendarMode),
    SecureStore.getItemAsync(preferenceKeys.language),
  ]);
  return {
    language: language === "en" ? "en" : "vi",
    startView: startViewOptions.find(([value]) => value === startView)?.[0] ?? defaultAppPreferences.startView,
    calendarMode: calendarModeOptions.find(([value]) => value === calendarMode)?.[0] ?? defaultAppPreferences.calendarMode,
  };
}

export function saveAppPreference<Key extends keyof AppPreferences>(key: Key, value: AppPreferences[Key]) {
  return SecureStore.setItemAsync(preferenceKeys[key], value);
}
