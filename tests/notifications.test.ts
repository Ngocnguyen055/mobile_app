import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { AddressInfo } from "node:net";
import { Types } from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  emitNotification,
  installNotificationRoutes,
  notificationRecipients,
  runDeadlineNotifications,
  runProjectDeadlineNotifications,
} from "../src/api/notifications.ts";
import { Discussion, Event, Notification, Project, Task } from "../src/api/models.ts";
import {
  accessibleProjectIds,
  projectAccess,
} from "../src/api/projectAccess.ts";

vi.mock("../src/api/models.ts", () => ({
  Project: { findById: vi.fn() },
  Task: { find: vi.fn() },
  Event: { find: vi.fn() },
  taskStatuses: ["todo", "doing", "done"],
  Discussion: { find: vi.fn() },
  Notification: {
    bulkWrite: vi.fn(),
    insertMany: vi.fn(),
    findOneAndUpdate: vi.fn(),
    find: vi.fn(),
  },
}));
vi.mock("../src/api/projectAccess.ts", () => {
  class HttpError extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    HttpError,
    accessibleProjectIds: vi.fn(),
    projectAccess: vi.fn(),
    idOf: (value: unknown) =>
      String(value && typeof value === "object" && "_id" in value ? value._id : (value ?? "")),
  };
});
const a = "000000000000000000000001";
const b = "000000000000000000000002";
const p = "000000000000000000000003";
const n = "000000000000000000000004";
async function withInboxApi(run: (url: string) => Promise<void>) {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = a;
    next();
  });
  installNotificationRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

afterEach(() => vi.clearAllMocks());
describe("durable project notifications", () => {
  it("filters removed project scopes and hidden-post previews when listing the inbox", async () => {
    vi.mocked(accessibleProjectIds).mockResolvedValue([p]);
    const rows = [
      {
        _id: n,
        type: "discussion_created",
        entityId: n,
        title: "hidden title",
      },
      { _id: b, type: "task_updated", entityId: b, title: "Task", taskStatus: "done" },
    ];
    const populate = vi.fn(() => query);
    const query = {
      sort: () => query,
      limit: () => query,
      populate,
      select: () => query,
      lean: async () => rows,
    };
    vi.mocked(Notification.find).mockReturnValue(query as never);
    vi.mocked(Discussion.find).mockReturnValue({
      select: () => ({ lean: async () => [{ _id: n, author: b, project: p }] }),
    } as never);
    vi.mocked(projectAccess).mockResolvedValue({
      permissions: { moderate: false },
    } as never);
    await withInboxApi(async (url) => {
      const response = await fetch(`${url}/notifications`);
      expect(await response.json()).toEqual([rows[1]]);
      expect(Notification.find).toHaveBeenCalledWith({
        user: a,
        project: { $in: [p] },
      });
      expect(populate).toHaveBeenCalledWith({
        path: "project",
        select: "name kind parentProject",
        populate: { path: "parentProject", select: "name" },
      });
    });
    expect(Task.find).not.toHaveBeenCalled();
  });

  it("returns status snapshots and looks up valid legacy task updates in a single query", async () => {
    const currentProject = { _id: p, name: "Project" };
    const otherProject = { _id: n, name: "Other project" };
    const missingTask = "000000000000000000000005";
    const snapshotTask = "000000000000000000000006";
    const rows = [
      { type: "task_updated", entityId: snapshotTask, project: currentProject, taskStatus: "todo" },
      { type: "task_updated", entityId: a, project: currentProject },
      { type: "task_updated", entityId: a, project: currentProject, title: "Earlier update" },
      { type: "task_updated", entityId: b, project: currentProject },
      { type: "task_updated", entityId: missingTask, project: currentProject },
      { type: "task_updated", entityId: "invalid", project: currentProject },
      { type: "task_assigned", entityId: a, project: currentProject },
    ];
    const inboxQuery = {
      sort: () => inboxQuery,
      limit: () => inboxQuery,
      populate: () => inboxQuery,
      select: () => inboxQuery,
      lean: async () => rows,
    };
    const taskSelect = vi.fn(() => ({
      lean: async () => [
        { _id: a, project: p, status: "doing" },
        { _id: b, project: otherProject._id, status: "done" },
      ],
    }));
    vi.mocked(accessibleProjectIds).mockResolvedValue([p, otherProject._id]);
    vi.mocked(Notification.find).mockReturnValue(inboxQuery as never);
    vi.mocked(Task.find).mockReturnValue({ select: taskSelect } as never);

    await withInboxApi(async (url) => {
      const response = await fetch(`${url}/notifications`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([
        rows[0],
        { ...rows[1], currentTaskStatus: "doing" },
        { ...rows[2], currentTaskStatus: "doing" },
        ...rows.slice(3),
      ]);
    });

    expect(Task.find).toHaveBeenCalledTimes(1);
    const filter = vi.mocked(Task.find).mock.calls[0][0] as {
      _id: { $in: unknown[] };
      project: { $in: unknown[] };
    };
    expect(filter._id.$in.map(String).sort()).toEqual([a, b, missingTask]);
    expect(filter.project.$in.map(String)).toEqual([p]);
    expect(taskSelect).toHaveBeenCalledExactlyOnceWith("project status");
  });

  it("persists the status snapshot on a task update notification", async () => {
    const query = {
      select: () => query,
      session: () => query,
      lean: async () => ({ members: [a, b] }),
    };
    vi.mocked(Project.findById).mockReturnValue(query as never);

    await emitNotification({
      actorId: a,
      recipientIds: [a, b],
      projectId: p,
      type: "task_updated",
      title: "Task updated",
      entityId: n,
      taskStatus: "done",
    });

    expect(Notification.insertMany).toHaveBeenCalledExactlyOnceWith(
      [expect.objectContaining({ entityId: n, taskStatus: "done" })],
      { session: undefined },
    );
  });

  it("excludes actor, duplicate participants and outsiders including mentions", async () => {
    expect(notificationRecipients([a, b, b, "outsider"], [a, b], a)).toEqual([
      b,
    ]);
    const query = {
      select: () => query,
      session: () => query,
      lean: async () => ({ members: [a, b] }),
    };
    vi.mocked(Project.findById).mockReturnValue(query as never);
    await emitNotification({
      actorId: a,
      recipientIds: [a, b, b, "outsider"],
      projectId: p,
      type: "comment_created",
      title: "Comment",
    });
    expect(Notification.insertMany).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          user: new Types.ObjectId(b),
          actor: new Types.ObjectId(a),
          project: new Types.ObjectId(p),
        }),
      ],
      { session: undefined },
    );
  });
  it("uses task and due timestamp for durable per-recipient reminder deduplication and skips archived scopes", async () => {
    const dueAt = new Date("2026-10-08T04:00:00Z");
    const tasksQuery = {
      select: () => tasksQuery,
      lean: async () => [
        { _id: n, project: p, assignee: a, dueAt, title: "First" },
        { _id: b, project: p, assignee: b, dueAt, title: "Archived" },
      ],
    };
    vi.mocked(Task.find).mockReturnValue(tasksQuery as never);
    vi.mocked(projectAccess)
      .mockResolvedValueOnce({ archived: false } as never)
      .mockResolvedValueOnce({ archived: true } as never);
    const projectQuery = {
      select: () => projectQuery,
      session: () => projectQuery,
      lean: async () => ({ members: [a, b] }),
    };
    vi.mocked(Project.findById).mockReturnValue(projectQuery as never);
    await runDeadlineNotifications(new Date("2026-10-07T04:01:00Z"));
    expect(Notification.bulkWrite).toHaveBeenCalledTimes(1);
    expect(Notification.bulkWrite).toHaveBeenCalledWith(
      [
        {
          updateOne: expect.objectContaining({
            filter: {
              user: new Types.ObjectId(a),
              dedupeKey: `deadline:${n}:${dueAt.toISOString()}`,
            },
            upsert: true,
          }),
        },
      ],
      { session: undefined },
    );
  });
  it("writes a deadline reminder only when scheduled and only for active project members", async () => {
    const now = new Date("2026-12-07T06:00:00Z");
    const deadline = new Date(+now + 3_600_000);
    const milestone = {
      _id: n,
      project: p,
      title: "Nộp báo cáo",
      startsAt: deadline,
      reminderOffsets: [3_600_000],
    };
    vi.mocked(Event.find).mockReturnValue({
      select: () => ({ lean: async () => [
        milestone,
        { ...milestone, reminderOffsets: [0] },
        { ...milestone, reminderOffsets: [] },
      ] }),
    } as never);
    const projectQuery = {
      select: () => projectQuery,
      session: () => projectQuery,
      lean: async () => ({ members: [a, b], archived: false }),
    };
    vi.mocked(Project.findById).mockReturnValue(projectQuery as never);
    vi.mocked(projectAccess).mockImplementation(async (_projectId, memberId) =>
      ({ archived: memberId === b }) as never,
    );

    await runProjectDeadlineNotifications(now);

    expect(Notification.bulkWrite).toHaveBeenCalledExactlyOnceWith([
      { updateOne: expect.objectContaining({
        filter: { user: new Types.ObjectId(a), dedupeKey: "project-deadline:" + n + ":" + deadline.toISOString() + ":advance" },
        update: { $setOnInsert: expect.objectContaining({ type: "project_deadline", entityId: n }) },
        upsert: true,
      }) },
    ], { session: undefined });
  });

  it("marks only owned notification rows in currently accessible projects", async () => {
    vi.mocked(accessibleProjectIds).mockResolvedValue([p]);
    vi.mocked(Notification.findOneAndUpdate).mockReturnValue({
      select: async () => null,
    } as never);
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.userId = a;
      next();
    });
    installNotificationRoutes(app);
    app.use(
      (_error: unknown, _req: Request, res: Response, _next: NextFunction) =>
        res.sendStatus(500),
    );
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      expect(
        (await fetch(`${url}/notifications/${n}/read`, { method: "PATCH" }))
          .status,
      ).toBe(404);
      expect(Notification.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: n, user: a, project: { $in: [p] } },
        { $set: { readAt: expect.any(Date) } },
        { new: true },
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
