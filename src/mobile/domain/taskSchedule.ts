import type { ScheduleOverride } from "../../shared/taskSchedule.ts";

export type TaskScheduleAction = { overrides?: ScheduleOverride[]; acceptConflicts?: boolean };

export function formatScheduleDuration(milliseconds: number) {
  const minutes = Math.ceil(Math.abs(milliseconds) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  return [days && `${days} ngày`, hours && `${hours} giờ`, remainder && `${remainder} phút`].filter(Boolean).join(" ") || "0 phút";
}
