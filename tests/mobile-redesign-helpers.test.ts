import { describe, expect, it } from "vitest";
import type { CalendarEvent, Task } from "../src/mobile/types/api.ts";
import { agendaNowIndex, agendaSlot, calendarAgenda, calendarTaskEntries } from "../src/mobile/utils/calendarAgenda.ts";
import { parseViDateTime } from "../src/mobile/utils/calendar.ts";
import { groupMyTasks } from "../src/mobile/utils/myTasks.ts";
import { groupProjectTasksByStatus } from "../src/mobile/utils/projectWork.ts";

const at = (value: string) => parseViDateTime(value).toISOString();
const task = (id: string, status: Task["status"], startsAt: string | null, dueAt: string | null) =>
  ({ _id: id, title: id, status, startsAt: startsAt && at(startsAt), dueAt: dueAt && at(dueAt), project: "p" }) as unknown as Task;
const event = (id: string, startsAt: string, endsAt: string, extra: Partial<CalendarEvent> = {}) =>
  ({ _id: id, title: id, startsAt: at(startsAt), endsAt: at(endsAt), allDay: false, project: null, ...extra }) as CalendarEvent;

describe("My tasks date grouping", () => {
  const now = parseViDateTime("14/12/2026 11:15").getTime();

  it("groups by Vietnam calendar day and derives overdue from the due time", () => {
    const groups = groupMyTasks([
      task("late", "doing", null, "13/12/2026 17:00"),
      task("today", "todo", null, "14/12/2026 14:00"),
      task("earlier-today", "todo", null, "14/12/2026 09:00"),
      task("tomorrow", "review", null, "15/12/2026 09:00"),
      task("later", "todo", null, "20/12/2026 09:00"),
      task("none", "todo", null, null),
      task("done", "done", null, "13/12/2026 09:00"),
    ], now);
    expect(groups.map(({ section, tasks }) => [section, tasks.map(({ _id }) => _id)])).toEqual([
      ["overdue", ["late", "earlier-today"]],
      ["today", ["today"]],
      ["tomorrow", ["tomorrow"]],
      ["upcoming", ["later"]],
      ["noDue", ["none"]],
      ["done", ["done"]],
    ]);
  });

  it("puts a completed task under done even when its deadline has passed", () => {
    expect(groupMyTasks([task("done", "done", null, "01/12/2026 09:00")], now)[0].section).toBe("done");
  });

  it("omits empty sections", () => {
    expect(groupMyTasks([], now)).toEqual([]);
  });
});

describe("Project task list", () => {
  it("keeps workflow states separate and sorts tasks within each visible group", () => {
    const rows = [
      task("done", "done", null, "14/12/2026 09:00"),
      task("review", "review", null, "14/12/2026 15:00"),
      task("todo", "todo", null, "14/12/2026 13:00"),
      task("later", "doing", null, "14/12/2026 14:30"),
      task("sooner", "doing", null, "14/12/2026 14:00"),
      task("changes", "changes", null, null),
    ];
    expect(groupProjectTasksByStatus(rows).map(({ status, tasks }) => [status, tasks.map(({ _id }) => _id)])).toEqual([
      ["doing", ["sooner", "later"]], ["todo", ["todo"]], ["review", ["review"]], ["changes", ["changes"]], ["done", ["done"]],
    ]);
  });
});

describe("Calendar agenda presentation", () => {
  const day = parseViDateTime("14/12/2026 12:00");

  it("labels starts, deadlines, all-day items and continuations for the selected day", () => {
    const tasks = calendarTaskEntries([
      task("starts", "todo", "14/12/2026 13:00", "14/12/2026 14:00"),
      task("due", "doing", "12/12/2026 09:00", "14/12/2026 16:00"),
      task("spans", "doing", "12/12/2026 09:00", "16/12/2026 09:00"),
    ]);
    const events = [
      event("meeting", "14/12/2026 09:00", "14/12/2026 10:00"),
      event("holiday", "14/12/2026 00:00", "15/12/2026 00:00", { allDay: true }),
      event("overnight", "13/12/2026 22:00", "14/12/2026 02:00"),
    ];
    const slots = Object.fromEntries(calendarAgenda(tasks, events, day).map((item) => [item.id, agendaSlot(item, day)]));
    expect(slots.starts).toEqual({ kind: "start", at: Date.parse(at("14/12/2026 13:00")) });
    expect(slots.due).toEqual({ kind: "due", at: Date.parse(at("14/12/2026 16:00")) });
    expect(slots.spans.kind).toBe("continues");
    expect(slots.meeting.kind).toBe("start");
    expect(slots.holiday.kind).toBe("allDay");
    expect(slots.overnight.kind).toBe("continues");
  });

  it("places the now line only on today, between past and future items", () => {
    const items = calendarAgenda([], [
      event("a", "14/12/2026 09:00", "14/12/2026 10:00"),
      event("b", "14/12/2026 14:00", "14/12/2026 15:00"),
    ], day);
    const now = parseViDateTime("14/12/2026 11:15").getTime();
    expect(agendaNowIndex(items, day, now)).toBe(1);
    expect(agendaNowIndex(items, day, parseViDateTime("14/12/2026 23:00").getTime())).toBe(2);
    expect(agendaNowIndex(items, day, parseViDateTime("15/12/2026 08:00").getTime())).toBe(-1);
  });
});
