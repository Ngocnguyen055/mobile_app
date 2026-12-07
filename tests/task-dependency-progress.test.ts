import { describe, expect, it } from "vitest";
import {
  taskProgressBlocks,
  type TaskDependency,
  type TaskWorkflowStatus,
} from "../src/shared/taskDependencyProgress.ts";

const predecessorId = "task-a";
const now = Date.parse("2026-12-02T10:00:00Z");
const at = (minutes: number) => new Date(now + minutes * 60_000);
function blocks(
  type: TaskDependency["type"],
  predecessor: TaskWorkflowStatus,
  next: TaskWorkflowStatus,
  current: TaskWorkflowStatus = "todo",
  lagMinutes = 0,
  advance = 0,
) {
  return taskProgressBlocks(current, next, [{ predecessorId, type, lagMinutes }], new Map([
    [predecessorId, {
      title: "Phân tích thiết kế",
      status: predecessor,
      startsAt: at(10),
      dueAt: at(30),
      startedAt: at(-5),
      completedAt: at(-2),
    }],
  ]), +at(advance));
}

describe("actual progress task dependencies", () => {
  it.each([
    ["FS", "doing", "done", "doing", "start"],
    ["SS", "todo", "doing", "doing", "start"],
    ["FF", "doing", "done", "done", "finish"],
    ["SF", "todo", "doing", "done", "finish"],
  ] as const)("enforces the predecessor and successor milestones for %s", (type, waiting, reached, next, target) => {
    expect(blocks(type, waiting, next)).toEqual([
      expect.objectContaining({ type, target, message: expect.stringContaining("Phân tích thiết kế") }),
    ]);
    expect(blocks(type, reached, next)).toEqual([]);
  });

  it("checks both milestones for direct completion and allows progress already made", () => {
    expect(blocks("FS", "todo", "done")).toHaveLength(1);
    expect(blocks("FF", "todo", "doing")).toEqual([]);
    expect(blocks("FS", "todo", "done", "doing")).toEqual([]);
    expect(blocks("FF", "todo", "doing", "done")).toEqual([]);
    expect(blocks("FS", "todo", "todo", "doing")).toEqual([]);
  });

  it("uses actual progress for positive lag and planned time to permit negative lag", () => {
    const waiting = blocks("FS", "done", "doing", "todo", 15, 12);
    expect(waiting[0]?.readyAt).toBe(+at(13));
    expect(blocks("FS", "done", "doing", "todo", 15, 13)).toEqual([]);
    expect(blocks("FS", "doing", "doing", "todo", 15, 90)[0]?.message).toContain("chờ thêm 15 phút");
    expect(blocks("FS", "doing", "doing", "todo", -10, 19)[0]?.readyAt).toBe(+at(20));
    expect(blocks("FS", "doing", "doing", "todo", -10, 20)).toEqual([]);
  });
});
