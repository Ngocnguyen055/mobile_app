import { describe, expect, it } from "vitest";
import type { Project, Task } from "../src/mobile/services/api.ts";
import { filterProjectWork, workDraftFromMessage } from "../src/mobile/utils/projectWork.ts";
import {
  compareTasksForDisplay,
  filterTaskMembers,
  groupTasksByAssignee,
  orderTaskAssignees,
  orderTaskPeople,
  taskAssigneeRole,
} from "../src/mobile/utils/taskGroups.ts";

const task = (id: string, assignee?: Task["assignee"]) =>
  ({ _id: id, title: id, assignee }) as Task;

describe("project workspace", () => {
  it("filters due dates and the next blocked transition using tasks across every board column", () => {
    const now = Date.parse("2026-12-05T00:00:00.000Z");
    const rows: Task[] = [
      { ...task("a", "other"), status: "todo", dueAt: "2026-12-04T23:00:00.000Z" },
      { ...task("b", "me"), status: "todo", dueAt: "2026-12-05T23:00:00.000Z", dependencies: [{ predecessorId: "a", type: "FS" }] },
      { ...task("c", "me"), status: "todo", dependencies: [{ predecessorId: "a", type: "FF" }] },
      { ...task("d", "me"), status: "doing", dependencies: [{ predecessorId: "a", type: "FF" }] },
      { ...task("e", "me"), status: "done", dueAt: "2026-12-04T20:00:00.000Z" },
    ];
    const all = new Map(rows.map((row) => [row._id, row]));
    const ids = (filter: Parameters<typeof filterProjectWork>[2], subset = rows) =>
      filterProjectWork(subset, all, filter, "me", now).map((row) => row._id);
    expect(ids("mine")).toEqual(["b", "c", "d", "e"]);
    expect(ids("dueSoon")).toEqual(["b"]);
    expect(ids("overdue")).toEqual(["a"]);
    expect(ids("blocked", rows.slice(1))).toEqual(["b", "d"]);
  });

  it("prepares a task draft from text or an attachment without exceeding the task field limits", () => {
    const attachment = { id: "file-1", name: "brief.pdf", mime: "application/pdf", size: 20 };
    expect(workDraftFromMessage({ body: "", attachments: [attachment] }, "Chung")).toEqual({
      title: "brief.pdf",
      description: "Tin nhắn từ kênh #Chung\n\nTệp trong tin nhắn: brief.pdf",
    });
    const draft = workDraftFromMessage({ body: "A".repeat(3300), attachments: [attachment] }, "Thiết kế");
    expect(draft.title).toHaveLength(120);
    expect(draft.description).toHaveLength(3000);
    expect(draft.description).toContain("Tệp trong tin nhắn: brief.pdf");
  });
});

describe("task assignee groups", () => {
  it("groups by assignee, puts the current user first, and unassigned last", () => {
    const groups = groupTasksByAssignee(
      [
        task("mine-z", "me"),
        task("other-1", "other"),
        task("mine-a", { _id: "me", name: "Bình", email: "b@test" }),
        task("none"),
      ],
      [
        { _id: "me", name: "Bình" },
        { _id: "other", name: "An" },
      ],
      "me",
    );

    expect(groups.map((group) => group.key)).toEqual([
      "me",
      "other",
      "unassigned",
    ]);
    expect(groups[0]).toMatchObject({ name: "Bình", isCurrentUser: true });
    expect(groups[0].tasks).toHaveLength(2);
    expect(groups[0].tasks.map((item) => item._id)).toEqual([
      "mine-a",
      "mine-z",
    ]);
    expect(groups[2].name).toBe("Chưa phân công");
  });

  it("orders progress people with the current user first and others alphabetically", () => {
    const ordered = orderTaskPeople(
      [
        { userId: "chi", name: "Chi" },
        { userId: "", name: "Chưa phân công" },
        { userId: "an", name: "An" },
        { userId: "me", name: "Bình" },
      ],
      [],
      "me",
    );

    expect(ordered.map((person) => person.userId)).toEqual([
      "me",
      "an",
      "chi",
      "",
    ]);
  });

  it("finds members by accent-insensitive name or email", () => {
    const members = [
      { _id: "one", name: "Nguyễn Bình", email: "binh@example.com" },
      { _id: "two", name: "An", email: "an@school.test" },
    ];

    expect(
      filterTaskMembers(members, "nguyen").map((member) => member._id),
    ).toEqual(["one"]);
    expect(
      filterTaskMembers(members, "school").map((member) => member._id),
    ).toEqual(["two"]);
  });

  it("puts the current user first, then hierarchy roles and names", () => {
    const project = {
      kind: "hierarchical",
      owner: "director",
      manager: "manager-z",
      parentProject: "root",
      children: [],
    } as unknown as Project;
    const members = [
      { _id: "employee-a", name: "An", email: "a@test", role: "EMPLOYEE" },
      {
        _id: "manager-z",
        name: "Zed",
        email: "z@test",
        role: "EMPLOYEE",
      },
      { _id: "director", name: "Bình", email: "b@test", role: "OWNER" },
      { _id: "me", name: "Chi", email: "c@test", role: "EMPLOYEE" },
      {
        _id: "manager-a",
        name: "An",
        email: "m@test",
        role: "MANAGER",
      },
    ] as const;

    expect(
      orderTaskAssignees(project, [...members], "me").map(
        (member) => member._id,
      ),
    ).toEqual(["me", "director", "manager-a", "manager-z", "employee-a"]);
    expect(taskAssigneeRole(project, members[2])).toBe("DIRECTOR");
    expect(taskAssigneeRole(project, members[1])).toBe("MANAGER");
    expect(taskAssigneeRole(project, members[0])).toBe("EMPLOYEE");
  });

  it("orders active tasks by deadline and FIFO creation before completed tasks", () => {
    const rows = [
      {
        ...task("done", "me"),
        status: "done",
        dueAt: "2026-11-06T01:00:00.000Z",
        createdAt: "2026-11-01T01:00:00.000Z",
      },
      {
        ...task("later", "me"),
        status: "todo",
        dueAt: "2026-11-08T01:00:00.000Z",
        createdAt: "2026-11-01T01:00:00.000Z",
      },
      {
        ...task("soon-new", "me"),
        status: "doing",
        dueAt: "2026-11-07T01:00:00.000Z",
        createdAt: "2026-11-03T01:00:00.000Z",
      },
      {
        ...task("soon-old", "me"),
        status: "todo",
        dueAt: "2026-11-07T01:00:00.000Z",
        createdAt: "2026-11-02T01:00:00.000Z",
      },
      {
        ...task("no-deadline", "me"),
        status: "todo",
        dueAt: null,
        createdAt: "2026-10-01T01:00:00.000Z",
      },
    ] as Task[];

    expect([...rows].sort(compareTasksForDisplay).map((item) => item._id)).toEqual([
      "soon-old",
      "soon-new",
      "later",
      "no-deadline",
      "done",
    ]);
    expect(
      groupTasksByAssignee(rows, [{ _id: "me", name: "Bình" }], "me")[0]
        .tasks.map((item) => item._id),
    ).toEqual(["soon-old", "soon-new", "later", "no-deadline", "done"]);
  });
});
