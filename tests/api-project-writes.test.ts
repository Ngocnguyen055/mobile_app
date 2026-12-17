import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose, { type ClientSession } from "mongoose";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { createApi } from "../backend/index.ts";
import { CrossProjectLink, Event, Project, Task } from "../backend/models.ts";
import * as access from "../backend/projectAccess.ts";
import * as notifications from "../backend/notifications.ts";
import { ProjectActivity, TaskWorkLog } from "../backend/projects/trackingModels.ts";

const userId = "100000000000000000000001";
const projectId = "200000000000000000000001";
const recordId = "300000000000000000000001";
const otherId = "100000000000000000000002";
const employeeId = "100000000000000000000003";
const session = { transaction: true } as unknown as ClientSession;
const token = jwt.sign(
  { sub: userId },
  process.env.JWT_SECRET || "local-development-only-secret",
);
const project = new Project({
  _id: projectId,
  name: "Child",
  kind: "hierarchical",
  owner: otherId,
  members: [userId, otherId, employeeId],
});
const scope: access.ProjectAccess = {
  project,
  root: project,
  role: "EMPLOYEE",
  archived: false,
  permissions: access.permissionsForProject("hierarchical", true, "EMPLOYEE"),
};
const query = (value: unknown) => ({
  session: vi.fn().mockResolvedValue(value),
});
let server: ReturnType<ReturnType<typeof createApi>["listen"]>;
let base: string;
const post = (path: string, body: unknown) =>
  fetch(base + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const patch = (path: string, body: unknown) =>
  fetch(base + path, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
const remove = (path: string) =>
  fetch(base + path, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

beforeEach(async () => {
  scope.archived = false;
  scope.project.kind = "hierarchical";
  scope.project.parentProject = null;
  scope.role = "EMPLOYEE";
  scope.permissions = access.permissionsForProject("hierarchical", true, "EMPLOYEE");
  vi.spyOn(mongoose.connection, "transaction").mockImplementation(
    async (action) => action(session),
  );
  vi.spyOn(access, "accessibleProjectIds").mockResolvedValue([projectId]);
  vi.spyOn(access, "lockWritableProject").mockImplementation(
    async (_id, _user, transaction, permission) => {
      expect(transaction).toBe(session);
      access.requireWritable(scope);
      if (permission) access.requirePermission(scope, permission);
      return scope;
    },
  );
  vi.spyOn(access, "withWritableProject").mockImplementation(
    async (_id, _user, action, permission) => {
      access.requireWritable(scope);
      if (permission) access.requirePermission(scope, permission);
      return action(scope, session);
    },
  );
  vi.spyOn(notifications, "emitNotification").mockResolvedValue(undefined);
  vi.spyOn(ProjectActivity, "create").mockImplementation(async () => []);
  vi.spyOn(TaskWorkLog, "deleteMany").mockResolvedValue({ acknowledged: true, deletedCount: 0 });
  server = createApi().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  vi.restoreAllMocks();
});

describe("personal calendar reads", () => {
  it("queries the signed-in user's tasks in accessible projects across a date range", async () => {
    const secondProject = "200000000000000000000002";
    vi.mocked(access.accessibleProjectIds).mockResolvedValue([projectId, secondProject]);
    const taskRow = {
      _id: recordId,
      assignee: userId,
      title: "Work through the requested dates",
      project: { _id: secondProject, name: "Second project", archived: false },
    };
    const taskQuery = {
      sort: vi.fn().mockReturnThis(),
      populate: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue([taskRow]),
    };
    const findTasks = vi.spyOn(Task, "find").mockReturnValue(taskQuery as never);
    vi.spyOn(Event, "find").mockReturnValue({
      sort: vi.fn().mockReturnThis(),
      populate: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue([]),
    } as never);

    const from = new Date("2026-12-03T17:00:00Z");
    const to = new Date("2026-12-04T17:00:00Z");
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
    const response = await fetch(`${base}/calendar?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ tasks: [taskRow], events: [] });
    const points = { $ne: null, $gte: from, $lt: to };
    expect(findTasks).toHaveBeenCalledWith({
      project: { $in: [projectId, secondProject] },
      assignee: userId,
      $or: [
        { dueAt: points },
        { dueAt: null, startsAt: points },
        { startsAt: { $ne: null, $lt: to }, dueAt: { $gte: to } },
      ],
    });
    expect(taskQuery.populate).toHaveBeenCalledWith("project", "name archived");
  });
});

describe("assigned task sources", () => {
  it("returns the project kind and parent name within the user's task scope", async () => {
    const childId = "200000000000000000000002";
    vi.mocked(access.accessibleProjectIds).mockResolvedValue([projectId, childId]);
    const tasks = [
      { title: "Standalone work", project: { _id: projectId, name: "Design", kind: "independent", archived: true } },
      { title: "Child work", project: {
        _id: childId, name: "Design", kind: "hierarchical",
        parentProject: { _id: "200000000000000000000003", name: "Launch program" },
      } },
    ];
    const taskQuery = {
      populate: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([...tasks, { title: "Missing project", project: null }]),
    };
    const find = vi.spyOn(Task, "find").mockReturnValue(taskQuery as never);

    const response = await fetch(`${base}/my-tasks`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(tasks);
    expect(find).toHaveBeenCalledWith({ assignee: userId, project: { $in: [projectId, childId] } });
    expect(taskQuery.populate).toHaveBeenCalledWith({
      path: "project",
      select: "name archived kind parentProject",
      populate: { path: "parentProject", select: "name" },
    });
  });
});

describe("task creation scope", () => {
  it.each([
    ["hierarchical", false, 403],
    ["hierarchical", true, 201],
    ["independent", false, 201],
  ] as const)("creates tasks in %s (subproject: %s) with status %s", async (kind, isChild, status) => {
    scope.project.kind = kind;
    scope.project.parentProject = isChild ? new mongoose.Types.ObjectId() : null;
    scope.role = kind === "hierarchical" ? "DIRECTOR" : "OWNER";
    scope.permissions = access.permissionsForProject(kind, isChild, scope.role);
    const task = new Task({ _id: recordId, project: projectId, title: "New task" });
    const create = vi.spyOn(Task, "create").mockResolvedValue([task] as never);

    const response = await post(`/projects/${projectId}/tasks`, { title: task.title });

    expect(response.status).toBe(status);
    expect(create).toHaveBeenCalledTimes(status === 201 ? 1 : 0);
    if (status === 201) {
      expect(ProjectActivity.create).toHaveBeenCalledWith([{
        kind: "task_created", project: projectId, actor: userId, taskId: recordId, title: task.title,
      }], { session });
    } else {
      expect(ProjectActivity.create).not.toHaveBeenCalled();
    }
  });
});

describe("project writes from employees", () => {
  it("accepts 30-minute, 5-minute, and start-time event reminders", async () => {
    const event = new Event({
      _id: recordId,
      title: "Personal",
      project: null,
      createdBy: userId,
      startsAt: new Date(Date.now() + 3600000),
      endsAt: new Date(Date.now() + 7200000),
    });
    vi.spyOn(Event, "findOne").mockReturnValue(query(event) as never);
    vi.spyOn(event, "save").mockResolvedValue(event);
    vi.spyOn(event, "populate").mockResolvedValue(event);
    const response = await patch(`/events/${recordId}`, {
      reminderOffsets: [1800000, 300000, 0],
    });
    expect(response.status).toBe(200);
    expect(event.reminderOffsets).toEqual([1800000, 300000, 0]);
  });

  it("blocks moving a personal event into a project before saving", async () => {
    const event = new Event({
      _id: recordId,
      title: "Personal",
      project: null,
      createdBy: userId,
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3600000),
    });
    vi.spyOn(Event, "findOne").mockReturnValue(query(event) as never);
    const save = vi.spyOn(event, "save");
    expect((await patch(`/events/${recordId}`, { projectId })).status).toBe(
      403,
    );
    expect(access.lockWritableProject).toHaveBeenCalledWith(
      projectId,
      userId,
      session,
      "manageTasks",
    );
    expect(save).not.toHaveBeenCalled();
  });
  it("blocks a project event write when archived, including a move out", async () => {
    scope.archived = true;
    const event = new Event({
      _id: recordId,
      title: "Project",
      project: projectId,
      createdBy: userId,
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3600000),
    });
    vi.spyOn(Event, "findOne").mockReturnValue(query(event) as never);
    const save = vi.spyOn(event, "save");
    expect(
      (await patch(`/events/${recordId}`, { projectId: null })).status,
    ).toBe(423);
    expect(save).not.toHaveBeenCalled();
  });
  it("allows only the assigned employee's status, preserving the version and session", async () => {
    const task = new Task({
      _id: recordId,
      project: projectId,
      title: "Assigned",
      assignee: userId,
      version: 3,
    });
    vi.spyOn(Task, "findOne").mockReturnValue(query(task) as never);
    const updated = new Task({ ...task.toObject(), status: "doing" });
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(updated);
    const route = `/projects/${projectId}/tasks/${recordId}`;
    expect(
      (await patch(route, { title: "Cannot edit", version: 3 })).status,
    ).toBe(403);
    expect(update).not.toHaveBeenCalled();
    expect((await patch(route, { status: "doing", version: 3 })).status).toBe(
      200,
    );
    expect(update).toHaveBeenCalledWith(
      { _id: recordId, project: projectId, version: 3 },
      { $set: { status: "doing", startedAt: expect.any(Date), completedAt: null }, $inc: { version: 1 } },
      { new: true, session },
    );
    expect(notifications.emitNotification).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: "task_updated", entityId: recordId, taskStatus: "doing", session }),
    );
    update.mockClear();
    task.assignee = new mongoose.Types.ObjectId(otherId);
    expect((await patch(route, { status: "done", version: 3 })).status).toBe(
      403,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("allows independent members to update only the status of their assigned tasks", async () => {
    scope.project.kind = "independent";
    scope.role = "MEMBER";
    scope.permissions = access.permissionsForProject("independent", false, "MEMBER");
    const task = new Task({
      _id: recordId,
      project: projectId,
      title: "Shared",
      assignee: otherId,
      version: 3,
    });
    vi.spyOn(Task, "findOne").mockReturnValue(query(task) as never);
    const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(task);
    const route = `/projects/${projectId}/tasks/${recordId}`;

    for (const data of [
      { status: "done" },
      { assignee: userId, status: "done" },
      { assignee: userId },
      { assignee: null },
      { title: "Edited", assignee: otherId },
    ]) {
      expect((await patch(route, { ...data, version: 3 })).status).toBe(403);
    }
    expect(update).not.toHaveBeenCalled();

    const deletion = vi.spyOn(Task, "deleteOne").mockResolvedValue({
      acknowledged: true,
      deletedCount: 1,
    });
    expect((await remove(route)).status).toBe(403);

    task.assignee = new mongoose.Types.ObjectId(userId);
    expect((await patch(route, { title: "Cannot edit", version: 3 })).status).toBe(403);
    expect((await patch(route, { status: "doing", description: "Cannot edit", version: 3 })).status).toBe(403);
    expect((await remove(route)).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    expect(deletion).not.toHaveBeenCalled();

    expect((await patch(route, { status: "doing", version: 3 })).status).toBe(200);
  });

  it.each([
    ["independent", false, "OWNER", otherId, 200],
    ["hierarchical", false, "DIRECTOR", employeeId, 200],
    ["hierarchical", true, "MANAGER", employeeId, 200],
    ["hierarchical", true, "MANAGER", otherId, 403],
    ["hierarchical", false, "MANAGER", employeeId, 403],
  ] as const)(
    "enforces %s task permissions (child=%s, role=%s, assignee=%s)",
    async (kind, child, role, assignee, expectedStatus) => {
      scope.project.kind = kind;
      scope.role = role;
      scope.permissions = access.permissionsForProject(kind, child, role);
      const task = new Task({
        _id: recordId,
        project: projectId,
        title: "Assigned",
        assignee,
        version: 3,
      });
      vi.spyOn(Task, "findOne").mockImplementation((filter) =>
        filter && "dependencies.predecessorId" in filter
          ? { select: () => query(null) } as never
          : query(task) as never,
      );
      const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(task);
      vi.spyOn(Task, "find").mockReturnValue({ select: () => ({ session: () => ({ lean: async () => [] }) }) } as never);
      vi.spyOn(CrossProjectLink, "deleteMany").mockResolvedValue({ acknowledged: true, deletedCount: 0 });
      const deletion = vi.spyOn(Task, "deleteOne").mockResolvedValue({
        acknowledged: true,
        deletedCount: 1,
      });
      const route = `/projects/${projectId}/tasks/${recordId}`;
      expect((await patch(route, { status: "done", version: 3 })).status).toBe(expectedStatus);
      expect((await patch(route, { title: "Edited", version: 3 })).status).toBe(expectedStatus);
      expect((await remove(route)).status).toBe(expectedStatus);
      if (expectedStatus === 200) {
        expect(update).toHaveBeenCalledTimes(2);
        expect(notifications.emitNotification).toHaveBeenLastCalledWith(
          expect.objectContaining({ type: "task_updated", taskStatus: task.status }),
        );
        expect(deletion).toHaveBeenCalledExactlyOnceWith(
          { _id: recordId, project: projectId },
          { session },
        );
      } else {
        expect(update).not.toHaveBeenCalled();
        expect(deletion).not.toHaveBeenCalled();
      }
    },
  );

});

describe("calendar project deadline milestones", () => {
  const begins = "2026-12-07T02:00:00.000Z";
  const input = {
    title: "Nộp báo cáo", kind: "project_deadline", startsAt: begins,
    endsAt: "2026-12-07T03:00:00.000Z", reminderOffsets: [3600000], allDay: false,
  };

  it("requires a project and a specific deadline time", async () => {
    const rejected = await post("/events", input);
    const allDay = await post("/events", { ...input, allDay: true, projectId });
    expect(rejected.status).toBe(400);
    expect(allDay.status).toBe(400);
  });

  it("stores a point in time under the project for a manager, while employees cannot create it", async () => {
    const create = vi.spyOn(Event, "create").mockImplementation(async (documents: unknown) => {
      const [data] = documents as Array<ConstructorParameters<typeof Event>[0]>;
      return [new Event({ ...data, _id: recordId })] as never;
    });
    vi.spyOn(Event.prototype, "populate").mockResolvedValue(undefined as never);
    const denied = await post("/events", { ...input, projectId });
    expect(denied.status).toBe(403);
    expect(create).not.toHaveBeenCalled();

    scope.role = "MANAGER";
    scope.permissions = access.permissionsForProject("hierarchical", true, "MANAGER");
    const saved = await post("/events", { ...input, projectId });
    expect(saved.status).toBe(201);
    expect(await saved.json()).toMatchObject({
      project: projectId,
      kind: "project_deadline",
      startsAt: begins,
      endsAt: new Date(Date.parse(begins) + 1).toISOString(),
      reminderOffsets: [3600000],
    });
  });
});
