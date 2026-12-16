import { expect, it } from "vitest";
import { summarizeEffort } from "../src/shared/projectTracking.ts";

it("separates missing estimates, zero estimates and removed tasks from overrun ranking", () => {
  const tasks = Array.from({ length: 8 }, (_, i) => ({
    _id: String(i), project: "p", title: "task " + i, estimatedMinutes: i === 7 ? null : i,
  }));
  const result = summarizeEffort(tasks, new Map([...tasks.map(t => [t._id, 60] as const), ["deleted", 120]]));
  expect(result).toMatchObject({ loggedMinutes: 480, estimatedMinutes: 21, unestimatedCount: 1,
    unestimatedMinutes: 60, overCount: 7 });
  expect(result.over.map(t => t._id)).toEqual(["0", "1", "2", "3", "4"]);
});
