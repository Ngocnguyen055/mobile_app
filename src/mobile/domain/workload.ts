import { uiCopy } from "../services/language.ts";
const hoursFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const weekDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

export const formatHours = (minutes: number) => uiCopy("{0} giờ", hoursFormat.format(minutes / 60));
export const formatWorkloadDate = (time: number) => weekDate.format(time);
export const hoursInput = (minutes?: number | null) => minutes == null ? "" : String(Math.round(minutes / 60 * 100) / 100).replace(".", ",");

export function parseHours(value: string, maxMinutes: number, label: string) {
  const entered = value.trim().replace(",", ".");
  if (!entered) return null;
  const hours = Number(entered);
  if (!/^\d+(\.\d{0,2})?$/.test(entered) || hours * 60 > maxMinutes)
    throw new Error(uiCopy("{0} phải từ 0 đến {1}.", label, formatHours(maxMinutes)));
  return Math.round(hours * 60);
}
