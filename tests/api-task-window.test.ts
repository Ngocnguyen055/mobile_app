import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { createApi } from "../src/api/index.ts";
import { Project, Task } from "../src/api/models.ts";
import * as projectAccess from "../src/api/projectAccess.ts";
import * as notifications from "../src/api/notifications.ts";
import { ProjectActivity } from "../src/api/projects/trackingModels.ts";
import { Types, type ClientSession } from "mongoose";

const userId = "000000000000000000000001";
const projectId = "000000000000000000000002";
const taskId = "000000000000000000000003";
const firstPredecessorId = "00000000000000000000000a";
const secondPredecessorId = "00000000000000000000000b";
const token = jwt.sign(
  { sub: userId },
  process.env.JWT_SECRET || "local-development-only-secret",
);

beforeEach(() => {
  vi.spyOn(ProjectActivity, "create").mockImplementation(async () => []);
});
afterEach(() => vi.restoreAllMocks());

async function withApi(run: (baseUrl: string) => Promise<void>) {
  const server = createApi().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const request = (
  baseUrl: string,
  path: string,
  method: string,
  body: unknown,
) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

const at = (time: string) => `2026-10-01T${time}:00.000Z`;
const taskListPath = `/projects/${projectId}/tasks`;
const taskPath = `${taskListPath}/${taskId}`;
const makeTask = (_id: string, title: string, startsAt: string, dueAt: string) =>
  new Task({ _id, project: projectId, title, startsAt: at(startsAt), dueAt: at(dueAt) });

function mockTaskWrites(tasks: InstanceType<typeof Task>[], role: "OWNER" | "MEMBER" = "OWNER") {
  const project = new Project({ _id: projectId, name: "Project", owner: userId, members: [userId] });
  const session = { transaction: true } as unknown as ClientSession;
  vi.spyOn(projectAccess, "withWritableProject").mockImplementation(async (_id, _user, action, permission) => {
    const access = {
      project,
      root: project,
      role,
      archived: false,
      permissions: projectAccess.permissionsForProject("independent", false, role),
    };
    if (permission) projectAccess.requirePermission(access, permission);
    return action(access, session);
  });
  vi.spyOn(notifications, "emitNotification").mockResolvedValue(undefined);
  vi.spyOn(Task, "find").mockReturnValue({
    select: () => ({ session: () => ({ lean: async () => tasks.map((task) => task.toObject()) }) }),
  } as never);
  return session;
}

describe("task time window API", () => {
  it("lets the assignee check an existing item while reserving structure and priority changes for managers", async () => {
    const task = makeTask(taskId, "Work", "08:00", "10:00");
    task.assignee = new Types.ObjectId(userId);
    task.checklist = [{ title: "Verify", done: false }] as typeof task.checklist;
    mockTaskWrites([task], "MEMBER");
    vi.spyOn(Task, "findOne").mockReturnValue({ session: async () => task } as never);
    const write = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue({ ...task.toObject(), version: 2 });

    await withApi(async (baseUrl) => {
      const valid = await request(baseUrl, taskPath, "PATCH", { version: 1, checklist: [{ title: "Verify", done: true }] });
      expect(valid.status).toBe(200);
      const rename = await request(baseUrl, taskPath, "PATCH", { version: 1, checklist: [{ title: "Replace", done: true }] });
      expect(rename.status).toBe(403);
      const priority = await request(baseUrl, taskPath, "PATCH", { version: 1, priority: "urgent" });
      expect(priority.status).toBe(403);
      expect(write).toHaveBeenCalledTimes(1);
      expect(write).toHaveBeenCalledWith(expect.objectContaining({ version: 1 }), expect.objectContaining({
        $set: expect.objectContaining({ checklist: [{ title: "Verify", done: true }] }), $inc: { version: 1 },
      }), expect.anything());
    });
  });
  it("keeps legacy tasks without startsAt valid and rejects invalid model windows", async () => {
    const legacy = new Task({
      project: projectId,
      title: "Task cũ",
      dueAt: new Date("2026-10-01T10:00:00.000Z"),
    });
    await expect(legacy.validate()).resolves.toBeUndefined();

    const invalid = new Task({
      project: projectId,
      title: "Task sai thời gian",
      startsAt: new Date("2026-10-01T10:00:00.000Z"),
      dueAt: new Date("2026-10-01T09:00:00.000Z"),
    });
    await expect(invalid.validate()).rejects.toThrow(
      "task start must be before due date",
    );
  });

  it("rejects an invalid create window before writing a task", async () => {
    vi.spyOn(Project, "findOne").mockResolvedValue({
      id: projectId,
      members: [userId],
    } as never);
    const create = vi.spyOn(Task, "create");

    await withApi(async (baseUrl) => {
      const response = await request(
        baseUrl,
        `/projects/${projectId}/tasks`,
        "POST",
        {
          title: "Khoảng thời gian sai",
          startsAt: "2026-10-01T10:00:00.000Z",
          dueAt: "2026-10-01T09:00:00.000Z",
        },
      );
      expect(response.status).toBe(400);
      expect(create).not.toHaveBeenCalled();
    });
  });

  it("validates a partial patch against stored dates and keeps optimistic versioning", async () => {
    const session = { transaction: true } as unknown as ClientSession;
    const project = new Project({
      _id: projectId,
      name: "Project",
      owner: userId,
      members: [userId],
    });
    vi.spyOn(projectAccess, "withWritableProject").mockImplementation(
      async (_id, _user, action) =>
        action(
          {
            project,
            root: project,
            role: "OWNER",
            archived: false,
            permissions: projectAccess.permissionsForProject(
              "independent",
              false,
              "OWNER",
            ),
          },
          session,
        ),
    );
    vi.spyOn(notifications, "emitNotification").mockResolvedValue(undefined);
    const find = vi.spyOn(Task, "findOne").mockReturnValue({
      session: () =>
        Promise.resolve({
          _id: taskId,
          title: "Task",
          startsAt: new Date("2026-10-01T08:00:00.000Z"),
          dueAt: new Date("2026-10-01T10:00:00.000Z"),
        }),
    } as never);
    vi.spyOn(Task, "find").mockReturnValue({
      select: () => ({ session: () => ({ lean: async () => [] }) }),
    } as never);
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue({
      _id: taskId,
      project: projectId,
      title: "Task",
      startsAt: null,
      dueAt: "2026-10-01T10:00:00.000Z",
      version: 8,
    } as never);

    await withApi(async (baseUrl) => {
      const invalid = await request(
        baseUrl,
        `/projects/${projectId}/tasks/${taskId}`,
        "PATCH",
        {
          startsAt: "2026-10-01T11:00:00.000Z",
          version: 7,
        },
      );
      expect(invalid.status).toBe(400);
      expect(find).toHaveBeenCalledWith({
        _id: taskId,
        project: projectId,
        version: 7,
      });
      expect(update).not.toHaveBeenCalled();

      const cleared = await request(
        baseUrl,
        `/projects/${projectId}/tasks/${taskId}`,
        "PATCH",
        { startsAt: null, version: 7 },
      );
      expect(cleared.status).toBe(200);
      expect(update).toHaveBeenCalledWith(
        { _id: taskId, project: projectId, version: 7 },
        { $set: { startsAt: null }, $inc: { version: 1 } },
        { new: true, session },
      );
    });
  });
});

describe("task dependency API", () => {
  it.each([
    ["FS", "start", "09:59", "10:00", "11:00"],
    ["SS", "start", "07:59", "08:00", "09:00"],
    ["FF", "finish", "09:59", "10:00", "07:00"],
    ["SF", "finish", "07:59", "08:00", "07:00"],
  ] as const)("enforces %s and permits equality at the linked milestone", async (type, target, tooSoon, allowed, other) => {
    const session = mockTaskWrites([makeTask(firstPredecessorId, "Task A", "08:00", "10:00")]);
    const create = vi.spyOn(Task, "create").mockResolvedValue([{}] as never);
    const body = (time: string) => ({
      title: "Task B",
      startsAt: at(target === "start" ? time : other),
      dueAt: at(target === "finish" ? time : other),
      dependencies: [{ predecessorId: firstPredecessorId.toUpperCase(), type }],
    });
    await withApi(async (baseUrl) => {
      const invalid = await request(baseUrl, taskListPath, "POST", body(tooSoon));
      expect(invalid.status).toBe(400);
      expect((await invalid.json()).error).toContain(`(${type} với “Task A”)`);
      expect(create).not.toHaveBeenCalled();
      expect((await request(baseUrl, taskListPath, "POST", body(allowed))).status).toBe(201);
      expect(create).toHaveBeenCalledWith([
        expect.objectContaining({ dependencies: [{ predecessorId: firstPredecessorId, type, lagMinutes: 0 }] }),
      ], { session });
    });
  });

  it("checks signed offsets on multiple dependencies and requires the linked milestones", async () => {
    mockTaskWrites([
      makeTask(firstPredecessorId, "Task A", "08:00", "10:00"),
      makeTask(secondPredecessorId, "Task C", "09:00", "13:00"),
    ]);
    const create = vi.spyOn(Task, "create").mockResolvedValue([{}] as never);
    const body = {
      title: "Task B",
      startsAt: at("10:30"),
      dueAt: at("12:45"),
      dependencies: [
        { predecessorId: firstPredecessorId, type: "FS", lagMinutes: 30 },
        { predecessorId: secondPredecessorId, type: "FF", lagMinutes: -15 },
      ],
    };
    await withApi(async (baseUrl) => {
      for (const changes of [{ startsAt: at("10:29") }, { dueAt: at("12:44") }, { dueAt: null }]) {
        expect((await request(baseUrl, taskListPath, "POST", { ...body, ...changes })).status).toBe(400);
      }
      expect(create).not.toHaveBeenCalled();
      expect((await request(baseUrl, taskListPath, "POST", body)).status).toBe(201);
    });
  });

  it("rejects self-links, duplicates, missing predecessors and a transitive cycle", async () => {
    const task = makeTask(taskId, "Task B", "08:00", "09:00");
    const first = makeTask(firstPredecessorId, "Task A", "09:00", "10:00");
    const second = makeTask(secondPredecessorId, "Task C", "10:00", "11:00");
    first.dependencies.push({ predecessorId: task._id, type: "FS" });
    second.dependencies.push({ predecessorId: first._id, type: "FS" });
    mockTaskWrites([task, first, second]);
    vi.spyOn(Task, "findOne").mockReturnValue({ session: async () => task } as never);
    const update = vi.spyOn(Task, "findOneAndUpdate");
    const link = (predecessorId: string) => ({ predecessorId, type: "SS" });
    await withApi(async (baseUrl) => {
      for (const [dependencies, message] of [
        [[link(taskId)], "chính nó"],
        [[link(firstPredecessorId), link(firstPredecessorId.toUpperCase())], "một lần"],
        [[link(projectId)], "cùng dự án"],
        [[link(secondPredecessorId)], "vòng lặp"],
      ] as const) {
        const response = await request(baseUrl, taskPath, "PATCH", { version: 1, dependencies });
        expect(response.status).toBe(400);
        expect((await response.json()).error).toContain(message);
      }
      expect(update).not.toHaveBeenCalled();
    });
  });

  it("protects dependent tasks when their predecessor is rescheduled or deleted", async () => {
    const predecessor = makeTask(taskId, "Task A", "08:00", "10:00");
    const dependent = makeTask(firstPredecessorId, "Task B", "10:00", "12:00");
    dependent.dependencies.push({ predecessorId: predecessor._id, type: "FS" });
    const session = mockTaskWrites([dependent]);
    vi.spyOn(Task, "findOne").mockImplementation((filter) => (
      filter && "dependencies.predecessorId" in filter
        ? { select: () => ({ session: async () => dependent }) }
        : { session: async () => predecessor }
    ) as never);
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(predecessor);
    const deletion = vi.spyOn(Task, "deleteOne");
    await withApi(async (baseUrl) => {
      const conflict = await request(baseUrl, taskPath, "PATCH", { version: 1, dueAt: at("10:01") });
      expect(conflict.status).toBe(400);
      expect((await conflict.json()).error).toContain("“Task B” phải bắt đầu");
      expect(update).not.toHaveBeenCalled();
      expect((await request(baseUrl, taskPath, "PATCH", { version: 1, dueAt: at("09:59") })).status).toBe(200);
      expect(Task.find).toHaveBeenCalledWith({ project: projectId, "dependencies.predecessorId": taskId });
      expect(update).toHaveBeenCalledWith(expect.anything(), expect.anything(), { new: true, session });

      const blocked = await fetch(`${baseUrl}${taskPath}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      expect(blocked.status).toBe(409);
      expect((await blocked.json()).error).toContain("Task B");
      expect(deletion).not.toHaveBeenCalled();
    });
  });

  it("blocks independent members from creating tasks while allowing assignees to update status", async () => {
    const task = makeTask(taskId, "Task B", "10:00", "12:00");
    task.assignee = new Types.ObjectId(userId);
    mockTaskWrites([], "MEMBER");
    vi.spyOn(Task, "findOne").mockReturnValue({ session: async () => task } as never);
    const create = vi.spyOn(Task, "create").mockResolvedValue([{}] as never);
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(task);
    await withApi(async (baseUrl) => {
      const dependencies = [{ predecessorId: firstPredecessorId, type: "FS" }];
      expect((await request(baseUrl, taskListPath, "POST", { title: "Task B", dependencies })).status).toBe(403);
      expect((await request(baseUrl, taskListPath, "POST", { title: "Task B" })).status).toBe(403);
      expect(create).not.toHaveBeenCalled();
      expect((await request(baseUrl, taskPath, "PATCH", { version: 1, dependencies: [] })).status).toBe(403);
      expect(update).not.toHaveBeenCalled();
      expect((await request(baseUrl, taskPath, "PATCH", { version: 1, status: "doing" })).status).toBe(200);
    });
  });

  it("blocks the assignee before the linked milestone or lag and stores actual progress once allowed", async () => {
    const predecessor = makeTask(firstPredecessorId, "Phân tích thiết kế", "08:00", "10:00");
    const task = makeTask(taskId, "Kiểm thử", "11:00", "12:00");
    task.assignee = new Types.ObjectId(userId);
    task.dependencies.push({ predecessorId: predecessor._id, type: "FS", lagMinutes: 15 });
    const session = mockTaskWrites([predecessor], "MEMBER");
    vi.spyOn(Task, "findOne").mockReturnValue({ session: async () => task } as never);
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(task);

    await withApi(async (baseUrl) => {
      const skipStart = await request(baseUrl, taskPath, "PATCH", { version: 1, status: "done" });
      expect(skipStart.status).toBe(409);
      expect(await skipStart.json()).toEqual({
        code: "TASK_DEPENDENCY_BLOCKED",
        error: expect.stringContaining("Chờ “Phân tích thiết kế” hoàn thành"),
      });
      predecessor.status = "done";
      predecessor.completedAt = new Date();
      const stillWaiting = await request(baseUrl, taskPath, "PATCH", { version: 1, status: "doing" });
      expect(stillWaiting.status).toBe(409);
      expect((await stillWaiting.json()).error).toContain("Chờ đến");
      expect(update).not.toHaveBeenCalled();

      predecessor.completedAt = new Date(Date.now() - 16 * 60_000);
      expect((await request(baseUrl, taskPath, "PATCH", { version: 1, status: "doing" })).status).toBe(200);
      expect(update).toHaveBeenLastCalledWith(
        expect.anything(),
        { $set: { status: "doing", startedAt: expect.any(Date), completedAt: null }, $inc: { version: 1 } },
        { new: true, session },
      );

      task.status = "doing";
      task.startedAt = new Date(Date.now() - 60_000);
      expect((await request(baseUrl, taskPath, "PATCH", { version: 1, status: "done" })).status).toBe(200);
      expect(update).toHaveBeenLastCalledWith(
        expect.anything(),
        { $set: { status: "done", startedAt: task.startedAt, completedAt: expect.any(Date) }, $inc: { version: 1 } },
        { new: true, session },
      );
    });
  });

  it("checks a linked task's initial status when it is created", async () => {
    mockTaskWrites([makeTask(firstPredecessorId, "Task A", "08:00", "10:00")]);
    const create = vi.spyOn(Task, "create");
    await withApi(async (baseUrl) => {
      const blocked = await request(baseUrl, taskListPath, "POST", {
        title: "Task B",
        status: "done",
        startsAt: at("10:00"),
        dueAt: at("11:00"),
        dependencies: [{ predecessorId: firstPredecessorId, type: "FS" }],
      });
      expect(blocked.status).toBe(409);
      expect((await blocked.json()).code).toBe("TASK_DEPENDENCY_BLOCKED");
      expect(create).not.toHaveBeenCalled();
    });
  });
});
