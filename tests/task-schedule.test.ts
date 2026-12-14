import { describe, expect, it } from "vitest";
import { analyzeProjectSchedule, findScheduleConflicts, planScheduleChange, type ScheduleTask } from "../src/shared/taskSchedule.ts";

const at = (hour: number, minute = 0) => new Date(Date.UTC(2028, 0, 3, hour, minute)).toISOString();
const task = (id: string, start: number, finish: number, dependencies: ScheduleTask["dependencies"] = []): ScheduleTask => ({
  _id: id, title: id, status: "todo", startsAt: at(start), dueAt: at(finish), dependencies,
});
const hour = 3_600_000;

describe("dependency scheduling", () => {
  it.each([
    ["FS", 10, 12, 2], ["SS", 8, 10, 2], ["FF", 9, 11, 1], ["SF", 6, 8, 2],
  ] as const)("preserves duration when %s moves its target milestone", (type, start, end, offset) => {
    const first = task("a", 8, 10);
    const second = task("b", start, end, [{ predecessorId: "a", type }]);
    const plan = planScheduleChange([first, second], { ...first, startsAt: at(10), dueAt: at(12) }, () => true);
    expect(plan.issues).toEqual([]);
    expect(plan.moves).toMatchObject([{ taskId: "b", after: { startsAt: at(start + offset), dueAt: at(end + offset) } }]);
  });

  it("propagates the strictest lag through a dependent with two predecessors", () => {
    const first = task("a", 8, 10);
    const second = task("b", 10, 11, [{ predecessorId: "a", type: "FS" }]);
    const third = task("c", 10, 12, [{ predecessorId: "a", type: "FS", lagMinutes: -30 }, { predecessorId: "b", type: "SS", lagMinutes: 15 }]);
    const plan = planScheduleChange([third, second, first], { ...first, dueAt: at(11) }, () => true);
    expect(plan.moves).toMatchObject([{ taskId: "b", after: { startsAt: at(11), dueAt: at(12) } }, { taskId: "c", after: { startsAt: at(11, 15), dueAt: at(13, 15) }, cause: { predecessorId: "b" } }]);
    expect(plan.finishAfter).toBe(at(13, 15));
  });

  it("leaves existing dates in place when a predecessor finishes earlier", () => {
    const first = task("a", 8, 10);
    const second = task("b", 10, 11, [{ predecessorId: "a", type: "FS" }]);
    expect(planScheduleChange([first, second], { ...first, dueAt: at(9) }, () => true).moves).toEqual([]);
  });

  it("surfaces cycles, missing windows and protected successors without moving them", () => {
    const first = task("a", 8, 10);
    const second = task("b", 10, 11, [{ predecessorId: "a", type: "FS" }]);
    const later = { ...first, dueAt: at(11) };
    const cycle = planScheduleChange([first, second], { ...later, dependencies: [{ predecessorId: "b", type: "SS" }] }, () => true);
    expect(cycle.issues.length).toBeGreaterThan(0);
    expect(planScheduleChange([first, { ...second, dueAt: null }], later, () => true).issues[0]?.taskId).toBe("b");
    expect(planScheduleChange([first, { ...second, status: "done" }], later, () => true).moves).toEqual([]);
    expect(planScheduleChange([first, second], later, () => false).issues[0]?.taskId).toBe("b");
  });

  it("computes float from the end of the plan through FS and FF connections", () => {
    const tasks = [task("a", 8, 10), task("b", 10, 11, [{ predecessorId: "a", type: "FS" }]),
      task("c", 9, 11, [{ predecessorId: "b", type: "FF" }]), task("d", 8, 9)];
    const { rows } = analyzeProjectSchedule(tasks);
    expect(new Map(rows.map((row) => [row.task._id, row.slack]))).toEqual(new Map([["a", 0], ["b", 0], ["c", 0], ["d", 2 * hour]]));
    const incomplete = { ...tasks[1], startsAt: null };
    expect(analyzeProjectSchedule([tasks[0], incomplete]).rows[0]?.slack).toBeNull();
  });

  it("keeps a manual duration and recalculates the work that depends on it", () => {
    const a = task("a", 8, 10);
    const b = task("b", 10, 12, [{ predecessorId: "a", type: "FS" }]);
    const c = task("c", 12, 13, [{ predecessorId: "b", type: "FS" }]);
    const plan = planScheduleChange([a, b, c], a, () => true, [{ taskId: "b", startsAt: at(11), dueAt: at(14) }]);
    expect(plan.issues).toEqual([]);
    expect(plan.moves).toMatchObject([
      { taskId: "b", mode: "manual", after: { startsAt: at(11), dueAt: at(14) } },
      { taskId: "c", mode: "automatic", after: { startsAt: at(14), dueAt: at(15) } },
    ]);
  });

  it("reports both invalid manual windows and linked milestones without silently overriding the edit", () => {
    const a = task("a", 8, 10);
    const b = task("b", 10, 12, [{ predecessorId: "a", type: "FS", lagMinutes: 15 }]);
    const plan = planScheduleChange([a, b], a, () => true, [{ taskId: "b", startsAt: at(9), dueAt: at(8) }]);
    expect(plan.issues).toEqual(expect.arrayContaining([expect.objectContaining({ taskId: "b", earliestAt: at(10, 15) })]));
    expect(plan.issues).toHaveLength(2);
    expect(plan.moves[0]?.after.startsAt).toBe(at(9));
  });

  it("reports only intersecting intervals for the same person and de-duplicates a changed pair", () => {
    const a = { taskId: "a", title: "a", assigneeId: "owner", startsAt: at(8), dueAt: at(10) };
    const b = { ...a, taskId: "b", startsAt: at(9), dueAt: at(11) };
    const touching = { ...a, taskId: "c", startsAt: at(11), dueAt: at(12) };
    const different = { ...a, taskId: "d", assigneeId: "someone-else" };
    expect(findScheduleConflicts([a, b], [a, b, touching, different])).toEqual([
      expect.objectContaining({ taskId: "a", otherTaskId: "b", startsAt: at(9), dueAt: at(10) }),
    ]);
  });

  it("places parallel successors together and gives their shared successor a separate level", () => {
    const first = task("a", 8, 10);
    const left = task("b", 10, 12, [{ predecessorId: "a", type: "FS" }]);
    const right = task("c", 8, 11, [{ predecessorId: "a", type: "SS" }]);
    const last = task("d", 12, 13, [{ predecessorId: "b", type: "FS" }, { predecessorId: "c", type: "FF" }]);
    const plan = planScheduleChange([last, right, first, left], { ...first, dueAt: at(11) }, () => true);
    expect(new Map(plan.chain.map(({ task: item, level }) => [item._id, level]))).toEqual(new Map([["a", 0], ["b", 1], ["c", 1], ["d", 2]]));
    expect(plan.chain.at(-1)?.task.dependencies).toEqual(last.dependencies);
    expect(plan.chain.at(-1)?.task.dueAt).toBe(at(14));
  });

  it("shows added overlap with both full windows and ignores overlap already present in the previous plan", () => {
    const a = { taskId: "a", title: "a", assigneeId: "owner", startsAt: at(8), dueAt: at(11) };
    const b = { ...a, taskId: "b", startsAt: at(9), dueAt: at(12) };
    const shorter = { ...a, dueAt: at(10) };
    expect(findScheduleConflicts([shorter], [shorter, b], [a, b])).toEqual([]);
    const longer = { ...a, dueAt: at(12) };
    expect(findScheduleConflicts([longer], [longer, b], [a, b])).toMatchObject([
      { startsAt: at(9), dueAt: at(12), planned: { startsAt: at(8), dueAt: at(12) }, otherPlanned: { startsAt: at(9), dueAt: at(12) } },
    ]);
  });

  it("recalculates the handoff when testing moves to avoid a meeting while enforcing the FS lag", () => {
    const a = task("api", 13, 14);
    const b = { ...task("test", 14, 15, [{ predecessorId: a._id, type: "FS", lagMinutes: 30 }]), startsAt: at(14, 30), dueAt: at(15, 30) };
    const c = { ...task("handoff", 15, 16, [{ predecessorId: b._id, type: "FS" }]), startsAt: at(15, 30) };
    const d = { ...task("meeting", 15, 16), startsAt: at(15, 30) };
    const original = [a, b, c, d];
    const proposed = { ...a, dueAt: at(15) };
    const windows = (rows: ScheduleTask[]) => rows.map(({ _id, title, startsAt, dueAt }) => ({
      taskId: _id, title, startsAt, dueAt, assigneeId: _id === b._id || _id === d._id ? "linh" : _id,
    }));
    const overlaps = (plan: ReturnType<typeof planScheduleChange>) => {
      const chain = windows(plan.chain.map(({ task }) => task));
      return findScheduleConflicts(chain, [...chain, ...windows([d])], windows(original));
    };
    const preview = planScheduleChange(original, proposed, () => true);
    expect(preview.moves).toMatchObject([
      { taskId: b._id, after: { startsAt: at(15, 30), dueAt: at(16, 30) } },
      { taskId: c._id, after: { startsAt: at(16, 30), dueAt: at(17) } },
    ]);
    expect(preview.finishBefore).toBe(at(16));
    expect(preview.finishAfter).toBe(at(17));
    expect(overlaps(preview)).toMatchObject([{ taskId: b._id, otherTaskId: d._id, startsAt: at(15, 30), dueAt: at(16) }]);
    const early = planScheduleChange(original, proposed, () => true, [{ taskId: b._id, startsAt: at(15, 10), dueAt: at(16, 10) }]);
    expect(early.issues).toMatchObject([{ taskId: b._id, earliestAt: at(15, 30) }]);
    const later = planScheduleChange(original, proposed, () => true, [{ taskId: b._id, startsAt: at(16), dueAt: at(17) }]);
    expect(later.issues).toEqual([]);
    expect(later.finishAfter).toBe(at(17, 30));
    expect(overlaps(later)).toEqual([]);
  });
});
