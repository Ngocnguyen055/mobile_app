import { describe, expect, it } from "vitest";
import { lastWorkloadWeek, summarizeDraftWorkload, summarizeWorkload, workloadWeekMs, workloadWeekStart } from "../src/shared/projectWorkload.ts";
import { compareScheduleBaseline } from "../src/shared/scheduleBaseline.ts";
import { taskInput, taskPatchInput } from "../src/api/tasks/schemas.ts";

const member = { _id: "member" };
const sunday = "2026-12-06T09:00:00+07:00";
const monday = "2026-12-07T09:00:00+07:00";
const week = workloadWeekStart(Date.parse(monday));

describe("weekly workload", () => {
  it("uses the Vietnam Monday boundary and splits estimates without losing minutes", () => {
    expect(new Date(week).toISOString()).toBe("2026-12-06T17:00:00.000Z");
    const task = { assignee: member, status: "todo" as const, startsAt: sunday, dueAt: monday, estimatedMinutes: 61 };
    expect(summarizeWorkload([task], week - workloadWeekMs).get(member._id)?.minutes).toBe(31);
    expect(summarizeWorkload([task], week).get(member._id)?.minutes).toBe(30);
    expect(lastWorkloadWeek({ ...task, dueAt: "2026-12-07T00:00:00+07:00" })).toBe(week - workloadWeekMs);
  });

  it("counts legacy due-only work, tracks missing inputs and excludes completed work", () => {
    const items = [
      { assignee: "member", status: "doing", dueAt: monday, estimatedMinutes: 180 },
      { assignee: "member", status: "todo", dueAt: monday },
      { assignee: "member", status: "todo", estimatedMinutes: 60 },
      { assignee: "member", status: "done", dueAt: monday, estimatedMinutes: 90 },
    ] as const;
    expect(summarizeWorkload(items, week).get("member")).toEqual({ minutes: 180, tasks: 2, unestimated: 1, unscheduled: 1 });
  });

  it("flags overload in an earlier affected week even when the last week has capacity", () => {
    const draft = { assignee: member, status: "todo" as const, startsAt: sunday, dueAt: monday, estimatedMinutes: 60 };
    const current = [{ ...draft, startsAt: undefined, dueAt: sunday, estimatedMinutes: 220 }];
    expect(summarizeDraftWorkload(draft, current, 240)).toEqual({
      weekCount: 2, overloadedWeeks: 1, peak: { week: week - workloadWeekMs, minutes: 250, unestimated: 0 },
    });
  });

  it("keeps estimates optional, editable, and removable on the task API", () => {
    expect(taskInput.safeParse({ title: "Legacy" }).success).toBe(true);
    expect(taskPatchInput.parse({ version: 1, estimatedMinutes: 90 }).estimatedMinutes).toBe(90);
    expect(taskPatchInput.parse({ version: 1, estimatedMinutes: null }).estimatedMinutes).toBeNull();
    expect(taskPatchInput.safeParse({ version: 1, estimatedMinutes: -1 }).success).toBe(false);
    expect(taskPatchInput.safeParse({ version: 1, estimatedMinutes: 1.5 }).success).toBe(false);
  });
});

describe("baseline comparison", () => {
  it("counts added and removed tasks, normalizes equivalent dates, and keeps the original finish", () => {
    const baseline = { capturedAt: sunday, capturedBy: member._id, tasks: [
      { taskId: "same", title: "Same", startsAt: sunday, dueAt: monday },
      { taskId: "moved", title: "Moved", dueAt: monday },
      { taskId: "removed", title: "Removed", dueAt: monday },
    ] };
    const later = "2026-12-07T11:00:00+07:00";
    const current = new Map([
      ["same", { startsAt: new Date(sunday).toISOString(), dueAt: monday }],
      ["moved", { dueAt: later }],
      ["added", { dueAt: later }],
    ]);
    const result = compareScheduleBaseline(baseline, current);
    expect(result).toMatchObject({ added: 1, changed: 1, finishBefore: Date.parse(monday), finishNow: Date.parse(later) });
    expect(result.removed.map((task) => task.taskId)).toEqual(["removed"]);
    expect(result.byTask.get("moved")?.dueAt).toBe(monday);
  });
});
