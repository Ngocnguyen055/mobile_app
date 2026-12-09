import { describe, expect, it } from "vitest";
import type { CalendarEvent, Task } from "../src/mobile/types/api.ts";
import {
  calendarAgenda,
  calendarEventTimeLabel,
  calendarOverlaps,
  calendarTaskEntries,
  hasCalendarOverlap,
  taskOccursBetween,
} from "../src/mobile/utils/calendarAgenda.ts";
import {
  WEEKDAY_LABELS,
  buildMonthGrid,
  buildWeekDays,
  buildYearMonths,
  dateKey,
  eventEndOneHourAfter,
  formatViCalendarTitle,
  formatViDate,
  formatViDateTime,
  formatViMonth,
  moveCalendarDate,
  parseViDateTime,
  sameDay,
  toViDateTimeInput,
} from "../src/mobile/utils/calendar.ts";

describe("Vietnamese calendar helpers", () => {
  it("builds September 2026 in Monday-first columns with complete weeks", () => {
    const grid = buildMonthGrid(parseViDateTime("26/09/2026 12:00"));
    expect(WEEKDAY_LABELS).toEqual(["T2", "T3", "T4", "T5", "T6", "T7", "CN"]);
    expect(grid).toHaveLength(35);
    expect(grid[0]).toBeNull();
    expect(dateKey(grid[1]!)).toBe("2026-09-01");
    expect(dateKey(grid[6]!)).toBe("2026-09-06");
    expect(dateKey(grid[30]!)).toBe("2026-09-30");
    expect(grid.slice(31)).toEqual([null, null, null, null]);
  });

  it("starts a Sunday week on the preceding Monday", () => {
    const week = buildWeekDays(parseViDateTime("27/09/2026 09:30"));
    expect(week.map(dateKey)).toEqual([
      "2026-09-21",
      "2026-09-22",
      "2026-09-23",
      "2026-09-24",
      "2026-09-25",
      "2026-09-26",
      "2026-09-27",
    ]);
    expect(formatViCalendarTitle(week[6], "week")).toBe(
      "Tuần 21/09/2026 – 27/09/2026",
    );
  });

  it("formats and parses Vietnamese dates independently of the host locale", () => {
    const date = parseViDateTime("26/09/2026 08:05");
    expect(date.toISOString()).toBe("2026-09-26T01:05:00.000Z");
    expect(formatViDate(date)).toBe("26/09/2026");
    expect(formatViDateTime(date)).toBe("26/09/2026 08:05");
    expect(toViDateTimeInput(date)).toBe("26/09/2026 08:05");
    expect(formatViMonth(date)).toBe("Tháng 9, 2026");
    expect(formatViCalendarTitle(date, "day")).toBe("26/09/2026");
    expect(formatViCalendarTitle(date, "month")).toBe("Tháng 9, 2026");
    expect(formatViCalendarTitle(date, "year")).toBe("Năm 2026");
    expect(() => parseViDateTime("31/02/2026 08:00")).toThrow(
      "Ngày giờ không hợp lệ",
    );
    expect(() => parseViDateTime("26/09/2026 24:00")).toThrow(
      "Ngày giờ không hợp lệ",
    );
  });

  it("uses Asia/Ho_Chi_Minh when an UTC instant crosses midnight", () => {
    const beforeMidnightUtc = new Date("2026-09-26T16:59:59.000Z");
    const afterMidnightUtc = new Date("2026-09-26T18:00:00.000Z");
    expect(dateKey(beforeMidnightUtc)).toBe("2026-09-26");
    expect(dateKey(afterMidnightUtc)).toBe("2026-09-27");
    expect(sameDay(afterMidnightUtc, parseViDateTime("27/09/2026 01:00"))).toBe(
      true,
    );
  });

  it("sets a new event end one hour after its selected start", () => {
    expect(eventEndOneHourAfter("09/11/2026 09:00")).toBe(
      "09/11/2026 10:00",
    );
    expect(eventEndOneHourAfter("31/12/2026 23:30")).toBe(
      "01/01/2027 00:30",
    );
  });

  it("clamps month navigation and handles leap years and year boundaries", () => {
    const january31 = parseViDateTime("31/01/2026 17:45");
    expect(toViDateTimeInput(moveCalendarDate(january31, "month", 1))).toBe(
      "28/02/2026 17:45",
    );
    expect(
      formatViDate(
        moveCalendarDate(parseViDateTime("31/01/2024 10:00"), "month", 1),
      ),
    ).toBe("29/02/2024");
    expect(
      formatViDate(
        moveCalendarDate(parseViDateTime("15/12/2026 10:00"), "month", 1),
      ),
    ).toBe("15/01/2027");
    expect(
      formatViDate(
        moveCalendarDate(parseViDateTime("01/01/2026 10:00"), "day", -1),
      ),
    ).toBe("31/12/2025");
    expect(
      formatViDate(
        moveCalendarDate(parseViDateTime("29/02/2024 10:00"), "year", 1),
      ),
    ).toBe("28/02/2025");
    expect(buildYearMonths(january31).map(dateKey)).toEqual([
      "2026-01-01",
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
      "2026-05-01",
      "2026-06-01",
      "2026-07-01",
      "2026-08-01",
      "2026-09-01",
      "2026-10-01",
      "2026-11-01",
      "2026-12-01",
    ]);
  });
});

describe("personal task calendar", () => {
  const instant = (value: string) => parseViDateTime(value).toISOString();
  const event = (_id: string, start: string, end: string): CalendarEvent => ({
    _id, title: _id, startsAt: instant(start), endsAt: instant(end),
    note: "", allDay: false, reminderOffsets: [],
  });
  const task = (_id: string, startsAt: string, dueAt: string, extra: Partial<Task> = {}): Task => ({
    _id,
    project: { _id, name: `Dự án ${_id}` },
    title: `Task ${_id}`,
    description: "",
    startsAt: instant(startsAt),
    dueAt: instant(dueAt),
    status: "todo",
    version: 1,
    ...extra,
  });

  it("merges all-day events, tasks and deadline milestones in local time", () => {
    const day = parseViDateTime("03/12/2026 12:00");
    const taskRows = calendarTaskEntries([task("task", "03/12/2026 10:00", "03/12/2026 13:00")]);
    const allDay = { ...event("all-day", "03/12/2026 00:00", "04/12/2026 00:00"), allDay: true };
    const meeting = event("meeting", "03/12/2026 09:00", "03/12/2026 10:00");
    const startsAt = instant("03/12/2026 17:00");
    const milestone = {
      ...meeting, _id: "deadline", kind: "project_deadline" as const, startsAt,
      endsAt: new Date(Date.parse(startsAt) + 1).toISOString(),
    };
    const events = [milestone, meeting, allDay];

    expect(calendarAgenda(taskRows, events, day).map(({ id }) => id)).toEqual(["all-day", "meeting", "task", "deadline"]);
    expect(calendarAgenda(taskRows, events, parseViDateTime("04/12/2026 12:00"))).toEqual([]);
  });

  it("shows the full planned span across months and keeps a deadline at local midnight visible", () => {
    const [entry] = calendarTaskEntries([task("A", "30/12/2026 09:00", "02/01/2027 00:00")]);
    expect(taskOccursBetween(entry, "2026-12-29")).toBe(false);
    expect(taskOccursBetween(entry, "2026-12-31")).toBe(true);
    expect(taskOccursBetween(entry, "2027-01-01")).toBe(true);
    expect(taskOccursBetween(entry, "2027-01-02")).toBe(true);
    expect(taskOccursBetween(entry, "2027-01-03")).toBe(false);
    expect(taskOccursBetween(entry, "2026-01-01", "2026-12-31")).toBe(true);
    expect(taskOccursBetween(entry, "2027-01-01", "2027-01-31")).toBe(true);
  });

  it("shows legacy tasks with one valid date on that day only", () => {
    const base = task("A", "03/12/2026 09:00", "04/12/2026 11:00");
    const entries = calendarTaskEntries([
      { ...base, _id: "due-only", startsAt: null },
      { ...base, _id: "start-only", dueAt: null },
      { ...base, _id: "undated", dueAt: null, startsAt: "invalid" },
    ]);
    expect(entries.map(({ task, startDay, endDay }) => [task._id, startDay, endDay])).toEqual([
      ["start-only", "2026-12-03", "2026-12-03"],
      ["due-only", "2026-12-04", "2026-12-04"],
    ]);
  });

  it("shows actual overlaps between projects and skips adjacent, completed, archived and undated work", () => {
    const first = task("A", "03/12/2026 09:00", "03/12/2026 11:00");
    const second = task("B", "03/12/2026 10:00", "03/12/2026 12:00");
    const adjacent = task("C", "03/12/2026 12:00", "03/12/2026 13:00");
    const entries = calendarTaskEntries([
      second,
      adjacent,
      { ...second, _id: "done", status: "done" },
      { ...second, _id: "archived", project: { _id: "archived", name: "Dự án lưu trữ", archived: true } },
      { ...second, _id: "no-start", startsAt: null },
      first,
    ]);
    const day = parseViDateTime("03/12/2026 19:00");
    expect(hasCalendarOverlap(entries, [], day)).toBe(true);
    expect(calendarOverlaps(entries, [], day)).toEqual([{
      first: { type: "task", value: first }, second: { type: "task", value: second },
      start: Date.parse(second.startsAt!), end: Date.parse(first.dueAt!),
    }]);
    expect(hasCalendarOverlap(calendarTaskEntries([second, adjacent]), [], day)).toBe(false);
  });

  it("clips an overnight conflict to the selected Vietnamese day", () => {
    const first = task("A", "03/12/2026 20:00", "04/12/2026 03:00");
    const second = task("B", "03/12/2026 23:00", "04/12/2026 01:00");
    const entries = calendarTaskEntries([first, second]);
    expect(calendarOverlaps(entries, [], parseViDateTime("03/12/2026 12:00"))).toEqual([{
      first: { type: "task", value: first }, second: { type: "task", value: second },
      start: +parseViDateTime("03/12/2026 23:00"), end: +parseViDateTime("04/12/2026 00:00"),
    }]);
    expect(calendarOverlaps(entries, [], parseViDateTime("04/12/2026 12:00"))).toEqual([{
      first: { type: "task", value: first }, second: { type: "task", value: second },
      start: +parseViDateTime("04/12/2026 00:00"), end: +parseViDateTime("04/12/2026 01:00"),
    }]);
    expect(hasCalendarOverlap(entries, [], parseViDateTime("05/12/2026 12:00"))).toBe(false);
  });

  it("shows a 06:30–07:10 conflict between timed DayMate and Google events", () => {
    const day = parseViDateTime("03/12/2026 12:00");
    const local = event("local", "03/12/2026 06:10", "03/12/2026 07:10");
    const google = { ...event("google", "03/12/2026 06:30", "03/12/2026 07:30"), source: "google" as const };
    const adjacent = event("adjacent", "03/12/2026 07:30", "03/12/2026 08:00");
    const ignored = [
      { ...local, _id: "all-day", allDay: true },
      { ...local, _id: "deadline", kind: "project_deadline" as const },
      { ...google, _id: "google-task", googleTaskStatus: "needsAction" as const },
    ];

    expect(calendarEventTimeLabel(local)).toBe("06:10–07:10");
    expect(calendarEventTimeLabel(google)).toBe("06:30–07:30");
    expect(hasCalendarOverlap([], [google, adjacent, ...ignored], day)).toBe(false);
    expect(hasCalendarOverlap([], [google, local], day)).toBe(true);
    expect(calendarOverlaps([], [google, adjacent, local, ...ignored], day)).toEqual([{
      first: { type: "event", value: local }, second: { type: "event", value: google },
      start: Date.parse(google.startsAt), end: Date.parse(local.endsAt),
    }]);
    expect(hasCalendarOverlap(calendarTaskEntries([task("mixed", "03/12/2026 06:50", "03/12/2026 07:20")]), [local], day)).toBe(true);
  });
});
