import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose, { type ClientSession } from "mongoose";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { createApi } from "../src/api/index.ts";
import { Event, Project, Task } from "../src/api/models.ts";
import * as access from "../src/api/projectAccess.ts";
import * as notifications from "../src/api/notifications.ts";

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
  server = createApi().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  vi.restoreAllMocks();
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
      { $set: { status: "doing" }, $inc: { version: 1 } },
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
      vi.spyOn(Task, "findOne").mockReturnValue(query(task) as never);
      const update = vi.spyOn(Task, "findOneAndUpdate").mockResolvedValue(task);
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
