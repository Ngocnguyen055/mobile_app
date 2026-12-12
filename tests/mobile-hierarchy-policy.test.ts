import { describe, expect, it } from "vitest";
import type { Project, Task } from "../src/mobile/services/api.ts";
import {
  canChangeTaskStatus,
  canCreateTask,
  canManageTask,
  effectiveTaskStatus,
  managedProjectsForMember,
  orderedProjectMembers,
} from "../src/mobile/domain/projectPolicy.ts";

describe("mobile hierarchical project policy", () => {
  const project = {
    archived: false,
    parentProject: null,
    permissions: { manageTasks: false, manageProject: false },
    members: [],
    children: [],
  } as unknown as Project;
  const task = {
    assignee: { _id: "a" },
    status: "todo",
    dueAt: "2026-09-01T00:00:00Z",
  } as Task;
  it("limits employee status updates to own tasks and disables writes while archived", () => {
    expect(canChangeTaskStatus(project, task, "a")).toBe(true);
    expect(canChangeTaskStatus(project, task, "b")).toBe(false);
    expect(canManageTask(project, task)).toBe(false);
    expect(
      canChangeTaskStatus(
        {
          ...project,
          myRole: "DIRECTOR",
          permissions: { ...project.permissions, manageProject: true },
        },
        task,
        "b",
      ),
    ).toBe(true);
    expect(canChangeTaskStatus({ ...project, archived: true }, task, "a")).toBe(
      false,
    );
  });
  it("allows independent members to update their own status and gives task management to the owner", () => {
    const independent: Project = {
      ...project,
      kind: "independent",
      myRole: "MEMBER",
      permissions: { ...project.permissions, manageTasks: true },
    };
    expect(canCreateTask(independent)).toBe(false);
    expect(canManageTask(independent, task)).toBe(false);
    expect(canChangeTaskStatus(independent, task, "a")).toBe(true);
    expect(canChangeTaskStatus(independent, task, "b")).toBe(false);
    expect(canChangeTaskStatus(independent, { ...task, assignee: undefined }, "b")).toBe(false);

    const owner: Project = {
      ...independent,
      myRole: "OWNER",
      permissions: { ...independent.permissions, manageProject: true },
    };
    expect(canCreateTask(owner)).toBe(true);
    expect(canCreateTask({ ...owner, archived: true })).toBe(false);
    expect(canManageTask(owner, task)).toBe(true);
    expect(canManageTask({ ...owner, archived: true }, task)).toBe(false);
    expect(canChangeTaskStatus(owner, task, "b")).toBe(true);
  });

  it("limits department managers to their own work and staff work in the managed project", () => {
    const child: Project = {
      ...project,
      owner: "legacy-owner",
      parentProject: "root",
      kind: "hierarchical",
      myRole: "MANAGER",
      members: [{ _id: "director", name: "Director", email: "", role: "DIRECTOR" }],
      permissions: { ...project.permissions, manageProject: true },
    };
    const directorTask = { ...task, assignee: "director" };
    expect(canManageTask(child, task)).toBe(true);
    expect(canManageTask(child, directorTask)).toBe(false);
    expect(canChangeTaskStatus(child, task, "manager")).toBe(true);
    expect(canChangeTaskStatus(child, directorTask, "manager")).toBe(false);
    const root: Project = { ...child, parentProject: null, permissions: project.permissions };
    expect(canManageTask(root, task)).toBe(false);
    expect(canChangeTaskStatus(root, task, "manager")).toBe(false);
    expect(canChangeTaskStatus(root, { ...task, assignee: "manager" }, "manager")).toBe(true);
  });

  it("allows updates to existing program tasks and creation inside its subprojects", () => {
    const program: Project = {
      ...project,
      kind: "hierarchical",
      myRole: "DIRECTOR",
      permissions: { ...project.permissions, manageProject: true },
    };
    expect(canCreateTask(program)).toBe(false);
    expect(canManageTask(program, task)).toBe(true);
    expect(canCreateTask({ ...program, parentProject: "parent" })).toBe(true);
  });

  it("derives overdue without discarding the workflow status", () => {
    expect(effectiveTaskStatus(task, Date.parse("2026-10-01"))).toBe("overdue");
    expect(
      effectiveTaskStatus(
        { ...task, status: "done" },
        Date.parse("2026-10-01"),
      ),
    ).toBe("done");
    expect(
      effectiveTaskStatus({ ...task, dueAt: null }, Date.parse("2026-10-01")),
    ).toBe("todo");
  });
  it("requires replacement for each child managed by the removed member", () => {
    const child = {
      ...project,
      _id: "child",
      parentProject: "root",
      members: [
        { _id: "a", name: "A", email: "a@example.test", role: "MANAGER" },
      ],
    } as Project;
    expect(
      managedProjectsForMember({ ...project, children: [child] }, "a").map(
        (p) => p._id,
      ),
    ).toEqual(["child"]);
    expect(
      managedProjectsForMember({ ...project, children: [child] }, "b"),
    ).toEqual([]);
    const summary = {
      _id: "summary-child",
      name: "Summary",
      description: "",
      managerId: "b",
      manager: null,
      memberCount: 1,
      archived: false,
      version: 1,
      accessible: false,
      managedByMe: false,
      progress: { total: 0, done: 0, overdue: 0, percent: 0 },
    };
    expect(
      managedProjectsForMember(
        { ...project, children: [summary] },
        "b",
      ).map((item) => item._id),
    ).toEqual(["summary-child"]);
  });
  it("keeps the director first and prioritizes the current user within their role", () => {
    const hierarchy = {
      ...project,
      kind: "hierarchical",
      childManagerIds: ["manager-z", "manager-me", "manager-a"],
      members: [
        {
          _id: "employee-a",
          name: "An",
          email: "employee-a@example.test",
          role: "EMPLOYEE",
        },
        {
          _id: "manager-z",
          name: "Zed",
          email: "manager-z@example.test",
          role: "EMPLOYEE",
        },
        {
          _id: "director",
          name: "Bình",
          email: "director@example.test",
          role: "DIRECTOR",
        },
        {
          _id: "employee-me",
          name: "Chi",
          email: "employee-me@example.test",
          role: "EMPLOYEE",
        },
        {
          _id: "manager-me",
          name: "Minh",
          email: "manager-me@example.test",
          role: "EMPLOYEE",
        },
        {
          _id: "manager-a",
          name: "An",
          email: "manager-a@example.test",
          role: "EMPLOYEE",
        },
        {
          _id: "employee-z",
          name: "Zoe",
          email: "employee-z@example.test",
          role: "EMPLOYEE",
        },
      ],
    } as Project;

    expect(
      orderedProjectMembers(hierarchy, "manager-me").map(
        (member) => member._id,
      ),
    ).toEqual([
      "director",
      "manager-me",
      "manager-a",
      "manager-z",
      "employee-a",
      "employee-me",
      "employee-z",
    ]);
    expect(
      orderedProjectMembers(hierarchy, "employee-me").map(
        (member) => member._id,
      ),
    ).toEqual([
      "director",
      "manager-a",
      "manager-me",
      "manager-z",
      "employee-me",
      "employee-a",
      "employee-z",
    ]);
  });
});
