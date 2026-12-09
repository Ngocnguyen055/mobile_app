import { uiCopy } from "../services/language.ts";
import type { ScheduleOverride } from "../../shared/taskSchedule.ts";

export type TaskScheduleAction = { overrides?: ScheduleOverride[]; acceptConflicts?: boolean };

export function formatScheduleDuration(milliseconds: number) {
  const minutes = Math.ceil(Math.abs(milliseconds) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  return [days && uiCopy("{0} ngày", days), hours && uiCopy("{0} giờ", hours), remainder && uiCopy("{0} phút", remainder)].filter(Boolean).join(" ") || uiCopy("0 phút");
}
