import { afterEach, describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { mockActiveSession, signTestSession } from "./sessionFixture.ts";
import { createApi } from "../backend/app.ts";
import { Discussion, Document, Event, Project, Task } from "../backend/models.ts";
import * as access from "../backend/projectAccess.ts";

const viewer = "000000000000000000000001";
const projectId = "000000000000000000000002";
const token = signTestSession(viewer);

const query = (rows: unknown[]) => ({ select: () => ({ sort: () => ({ skip: () => ({
  limit: () => ({ maxTimeMS: () => ({ lean: async () => rows }) }),
}) }) }) });

afterEach(() => vi.restoreAllMocks());

async function search(queryText: string, authorized = true) {
  mockActiveSession();
  const server = createApi().listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/search?q=${encodeURIComponent(queryText)}`, {
      headers: authorized ? { Authorization: `Bearer ${token}` } : {},
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("global search access", () => {
  it("scopes every search and protects personal events, with Vietnamese accent folding and literal punctuation", async () => {
    const projects = [{ _id: projectId, name: "Đồ án (UI)" }];
    vi.spyOn(access, "accessibleProjectIds").mockResolvedValue([projectId]);
    const projectsQuery = vi.spyOn(Project, "find").mockReturnValue(query(projects) as never);
    const tasks = vi.spyOn(Task, "find").mockReturnValue(query([]) as never);
    const events = vi.spyOn(Event, "find").mockReturnValue(query([]) as never);

    const posts = vi.spyOn(Discussion, "find").mockReturnValue(query([]) as never);
    vi.spyOn(Document, "aggregate").mockReturnValue({ option: async () => [] } as never);
    await expect(search("do an (ui)")).resolves.toEqual({ status: 200, body: { projects, tasks: [], events: [], posts: [], files: [], more: false } });
    expect(posts.mock.calls[0][0]).toMatchObject({ project: { $in: [projectId] }, hidden: { $ne: true } });
    const projectFilter = projectsQuery.mock.calls[0][0] as { name: RegExp };
    expect(projectFilter).toMatchObject({ _id: { $in: [projectId] }, deletedAt: null });
    expect(projectFilter.name.test("Đồ án (UI)")).toBe(true);
    expect(projectFilter.name.test("Đồ án UI")).toBe(false);
    expect(tasks.mock.calls[0][0]).toMatchObject({ project: { $in: [projectId] } });
    expect(events.mock.calls[0][0]).toMatchObject({ $or: [{ project: null, createdBy: viewer }, { project: { $in: [projectId] } }] });
  });

  it("rejects unauthorized and underspecified requests before searching", async () => {
    const scopes = vi.spyOn(access, "accessibleProjectIds");
    expect((await search("demo", false)).status).toBe(401);
    expect((await search("x")).status).toBe(400);
    expect(scopes).not.toHaveBeenCalled();
  });
});
