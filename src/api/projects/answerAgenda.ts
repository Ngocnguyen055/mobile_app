import { readCalendarFeed } from "../calendar/readFeed.ts";
import { idOf } from "../projectAccess.ts";
import { workloadWeekMs, workloadWeekStart } from "../../shared/projectWorkload.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { answerDate, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { followUpPattern } from "./answerIntent.ts";

export const agendaPeriods = ["today", "tomorrow", "this_week", "next_week", "upcoming"] as const;
type AgendaPeriod = typeof agendaPeriods[number];
const day = 86_400_000;
export const vietnamDayStart = (timestamp: number) => {
  const offset = 7 * 3_600_000;
  return Math.floor((timestamp + offset) / day) * day - offset;
};

export function planAgendaQuestion(question: string, previous = ""): AgendaPeriod | null {
  const text = normalizeQuestion(question);
  const calendarWords = /\b(calendar|agenda|schedule|meetings?|events?|lich|su kien|cuoc hop)\b/u;
  if (!calendarWords.test(text) && !(followUpPattern.test(text) && calendarWords.test(normalizeQuestion(previous)))) return null;
  if (/\b(projects?|du an|how to|how (?:do|can) i (?:add|create|change|edit|sync)|cach|huong dan|dong bo|tao|sua|xoa|dia diem|location|where)\b/u.test(text)) return null;
  if (/\b(tomorrow|ngay mai)\b/u.test(text)) return "tomorrow";
  if (/\b(next week|tuan sau|tuan toi)\b/u.test(text)) return "next_week";
  if (/\b(this week|tuan nay)\b/u.test(text)) return "this_week";
  if (/\b(today|hom nay)\b/u.test(text)) return "today";
  if (/\b(upcoming|sap toi|sap dien ra)\b/u.test(text)) return "upcoming";
  return null;
}

export async function answerAgenda(userId: string, period: AgendaPeriod, language: AnswerLanguage, googleEnabled: boolean, now = new Date(),
  filter: "all" | "events" | "tasks" | "google" = "all"): Promise<ProjectAnswer> {
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const today = vietnamDayStart(+now);
  const week = workloadWeekStart(+now);
  const bounds = {
    today: [today, today + day], tomorrow: [today + day, today + 2 * day],
    this_week: [week, week + workloadWeekMs], next_week: [week + workloadWeekMs, week + 2 * workloadWeekMs],
    upcoming: [+now, +now + workloadWeekMs],
  };
  const [start, end] = bounds[period];
  const { events, tasks } = await readCalendarFeed(userId, new Date(start), new Date(end), googleEnabled);
  const scheduled = [
    ...events.filter((event) => filter !== "tasks" && (filter !== "google" || "source" in event && event.source === "google")).map((event) => {
      const date = answerDate(event.startsAt, language, !event.allDay);
      const excerpt = [date, "location" in event && event.location].filter(Boolean).join(" · ");
      return { time: +event.startsAt, source: {
        id: idOf(event._id), title: event.title, kind: "event", excerpt,
        projectId: "project" in event ? idOf(event.project) || undefined : undefined,
      } satisfies ProjectAnswerSource };
    }),
    ...tasks.flatMap((task) => {
      if (task.status === "done" || filter === "google" || filter === "events") return [];
      const inPeriod = (value: Date | undefined | null) => value && +value >= start && +value < end;
      const due = inPeriod(task.dueAt);
      const timestamp = due ? task.dueAt : inPeriod(task.startsAt) ? task.startsAt : null;
      const spansPeriod = task.startsAt && +task.startsAt < start && task.dueAt && +task.dueAt >= end;
      if (!timestamp && !spansPeriod) return [];
      return [{ time: timestamp ? +timestamp : start, source: {
        id: idOf(task._id), title: task.title, kind: "task", projectId: idOf(task.project),
        excerpt: timestamp ? `${due ? t("Hạn chót", "Due") : t("Bắt đầu", "Starts")} · ${answerDate(timestamp, language, true)}`
          : t("Việc kéo dài qua khoảng này, chưa đến hạn", "Spans this period, due later"),
      } satisfies ProjectAnswerSource }];
    }),
  ].sort((left, right) => left.time - right.time);
  const sources: ProjectAnswerSource[] = scheduled.slice(0, 12).map(({ source }) => source);
  const label = filter === "google" ? t("Mục từ Google Calendar", "Google Calendar imports")
    : filter === "tasks" ? t("Công việc đang mở trên lịch", "Open tasks on your calendar")
      : filter === "events" ? t("Sự kiện trên lịch", "Calendar events") : t("Lịch của tôi", "My calendar");
  const answer = [
    `${label} · ${answerDate(new Date(start), language)}` +
      (end - start > day ? ` – ${answerDate(new Date(end - 1), language)}` : ""),
    !scheduled.length && (filter === "all"
      ? t("Bạn không có sự kiện hay công việc đang mở trong khoảng này.", "You have no events or open tasks in this period.")
      : t("Không có mục khớp bộ lọc trong khoảng này.", "No items match this filter in the selected period.")),
    ...sources.map((source, index) => `• ${source.title} · ${source.excerpt} [${index + 1}]`),
    scheduled.length > sources.length && t(`Hiển thị ${sources.length}/${scheduled.length} mục.`, `Showing ${sources.length} of ${scheduled.length} calendar items.`),
  ].filter(Boolean).join("\n");
  sources.push({ kind: "event_list", id: "calendar", title: label, excerpt: t("Mở lịch DayMate", "Open your DayMate calendar"),
    guideDestination: { area: "app", view: "calendar" } });
  return { answer, generation: "summary", sources };
}
