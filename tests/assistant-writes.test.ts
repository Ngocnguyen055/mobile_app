import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Task } from "../backend/models.ts";
import type { ProjectAccess } from "../backend/projectAccess.ts";
import { runAssistantWrite } from "../backend/projects/assistantWrites.ts";
import { directAccess } from "../backend/projects/assistantAccess.ts";
import { createProject } from "../backend/projects/routes.ts";
import { editTask, removeTask } from "../backend/tasks/routes.ts";

vi.mock("../backend/projects/assistantAccess.ts", () => ({ directAccess: vi.fn() }));
vi.mock("../backend/projects/routes.ts", () => ({ createProject: vi.fn() }));
vi.mock("../backend/tasks/routes.ts", () => ({ editTask: vi.fn(), removeTask: vi.fn() }));

const receipts = mongoose.model("AssistantReceipt");
const scope = { project: { _id: "chosen", name: "Hội sách" } } as unknown as ProjectAccess;
const actionId = randomUUID();
const run = (question: string, access: ProjectAccess | null = scope) => runAssistantWrite({
  userId: "nam", language: "vi", googleEnabled: false, actionId, question, access, proposal: null,
});
const task = { _id: "ticket", version: 4, status: "review", title: "In vé" };
function tasks(rows: typeof task[]) {
  const limit = vi.fn(() => ({ lean: async () => rows }));
  vi.spyOn(Task, "find").mockReturnValue({ limit } as never);
  return limit;
}

beforeEach(() => {
  vi.mocked(directAccess).mockResolvedValue(true);
  vi.spyOn(receipts, "create").mockResolvedValue({} as never);
  vi.spyOn(receipts, "updateOne").mockResolvedValue({} as never);
});
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

it("checks direct permission again before committing", async () => {
  vi.mocked(directAccess).mockResolvedValue(false);
  await expect(run("Tạo dự án Hội sách")).rejects.toThrow("đã tắt");
  expect(receipts.create).not.toHaveBeenCalled();
  expect(createProject).not.toHaveBeenCalled();
});
it("never writes a second time for the same account and action id", async () => {
  vi.mocked(receipts.create).mockRejectedValueOnce(new mongoose.mongo.MongoServerError({ code: 11000 }));
  expect((await run("Tạo dự án Hội sách"))?.change).toBeUndefined();
  expect(receipts.create).toHaveBeenCalledWith(expect.objectContaining({ _id: "nam:" + actionId }));
  expect(createProject).not.toHaveBeenCalled();
});
it("passes the authenticated actor and observed task version to the normal workflow", async () => {
  tasks([task]);
  vi.mocked(editTask).mockResolvedValue(task as never);
  const result = await run("Duyệt việc “In vé”");
  expect(Task.find).toHaveBeenCalledWith({ project: "chosen", title: "In vé" });
  expect(editTask).toHaveBeenCalledWith("nam", "chosen", "ticket", { version: 4, status: "done" });
  expect(result?.change).toMatchObject({ id: "ticket", projectId: "chosen", entity: "task" });
});
it("blocks an ambiguous deletion even if the first matching task is writable", async () => {
  const limit = tasks([task, { ...task, _id: "another" }]);
  expect((await run("Xóa việc “In vé”"))?.change).toBeUndefined();
  expect(limit).toHaveBeenCalledWith(2);
  expect(removeTask).not.toHaveBeenCalled();
});
it("does not infer an approval target from other projects or skip review", async () => {
  const limit = tasks([{ ...task, status: "doing" }]);
  await run("Duyệt việc “In vé”", null);
  expect(limit).not.toHaveBeenCalled();
  await run("Duyệt việc “In vé”");
  expect(editTask).not.toHaveBeenCalled();
});
it("cannot turn a model reply or a request for instructions into a write", async () => {
  expect(await run("Làm thế nào để tạo dự án Hội sách?")).toBeNull();
  expect(await run("Có, làm đi")).toBeNull();
  expect(receipts.create).not.toHaveBeenCalled();
});
