import type { Express, Request, RequestHandler, Response } from "express";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { config as loadEnvironment } from "dotenv";
import { groundedAssistantFlow, type ProjectAnswer, type ProjectAnswerExchange } from "../shared/projectAnswers.ts";
import { daymateEval } from "./daymate-eval-cases.ts";
import { installProjectAnswerRoutes } from "../backend/projects/answerRoutes.ts";
vi.mock("../backend/projects/assistantAccess.ts", async (original) => ({
  ...await original<typeof import("../backend/projects/assistantAccess.ts")>(), readAssistantLevel: async () => "confirm",
}));
import { normalizeQuestion } from "../backend/projects/answerFacts.ts";

const data = vi.hoisted(() => {
  const own = "viewer";
  const program = { _id: "program", name: "Không gian Atlas", kind: "hierarchical", owner: "owner", members: ["owner", own, "an", "binh-1", "binh-2"], createdAt: new Date("2026-12-02T01:00:00Z") };
  const child = { _id: "child", name: "Trang web", kind: "hierarchical", owner: "owner", manager: "an", parentProject: "program", members: ["an", own] };
  const outside = { _id: "outside", name: "Nghiên cứu", kind: "independent", owner: own, members: [own] };
  const sameName = { _id: "other", name: "Trang web", kind: "independent", owner: own, members: [own] };
  const privateProject = { _id: "private", name: "Khu vực giới hạn", kind: "independent", owner: "private-owner", members: [] };
  const people = [{ _id: own, name: "Mai" }, { _id: "owner", name: "Vy" }, { _id: "an", name: "An" }, { _id: "binh-1", name: "Bình" }, { _id: "binh-2", name: "Bình" }];
  const tasks = [
    { _id: "an-task", project: "child", title: "Chuẩn bị demo", status: "doing", assignee: "an", dueAt: new Date("2026-12-11T04:00:00Z") },
    { _id: "my-task", project: "program", title: "Sửa lịch", status: "todo", assignee: own, dueAt: new Date("2026-12-11T03:00:00Z") },
    { _id: "my-next", project: "child", title: "Kiểm tra cập nhật", status: "todo", assignee: own, dueAt: new Date("2026-12-15T03:00:00Z") },
    { _id: "outside-task", project: "outside", title: "Khảo sát", status: "todo", assignee: own, dueAt: new Date("2026-12-09T04:00:00Z") },
    { _id: "secret-task", project: "private", title: "PRIVATE", status: "todo", assignee: own },
  ];
  const projects = [program, child, outside, sameName, privateProject];
  const visible = projects.slice(0, -1).map((row) => row._id);
  const calls: Record<string, unknown>[] = [];
  type Filter = Record<string, unknown>;
  function match(row: Filter, filter: Filter) {
    return Object.entries(filter).every(([field, value]) => {
      const actual = row[field];
      if (value && typeof value === "object") {
        const op = value as { $in?: unknown[]; $ne?: unknown; $lt?: Date; $gte?: Date; $lte?: Date };
        if (op.$in && !op.$in.map(String).includes(String(actual))) return false;
        if ("$ne" in op && op.$ne === actual) return false;
        if (op.$lt && (!(actual instanceof Date) || actual >= op.$lt)) return false;
        if (op.$lte && (!(actual instanceof Date) || actual > op.$lte)) return false;
        if (op.$gte && (!(actual instanceof Date) || actual < op.$gte)) return false;
        return true;
      }
      return value === null ? actual == null : String(value) === String(actual);
    });
  }
  function rows<T>(items: T[]) {
    let values = items;
    const query = { select: () => query, sort: () => query, session: () => query,
      limit: (n: number) => { values = values.slice(0, n); return query; },
      populate: () => query, lean: async () => values, then: (resolve: (items: T[]) => unknown) => Promise.resolve(resolve(values)) };
    return query;
  }
  return { own, program, projects, visible, people, tasks, calls, match, rows };
});

vi.mock("../backend/models.ts", () => {
  const empty = { find: () => data.rows([]), distinct: async () => [] };
  return {
    Project: { find: (filter: Record<string, unknown>) => data.rows(data.projects.filter((row) => data.match(row, filter))) },
    User: { find: (filter: Record<string, unknown>) => data.rows(data.people.filter((row) => data.match(row, filter))) },
    ProjectMember: { find: () => data.rows([{ project: "child", user: "an", role: "MANAGER" }]) },
    Task: {
      aggregate: async ([first, next]: { $match?: Record<string, unknown>; $facet?: unknown }[]) => {
        data.calls.push(first.$match!);
        const items = data.tasks.filter((row) => data.match(row, first.$match!));
        if (!next.$facet) return [{ total: items.length, completed: 0 }];
        return [{ counts: data.people.map(({ _id }) => ({ _id, count: items.filter((item) => item.assignee === _id).length, done: 0 })), samples: items }];
      },
      find: (filter: Record<string, unknown>) => {
        data.calls.push(filter);
        return data.rows(data.tasks.filter((row) => data.match(row, filter)).map((row) => ({ ...row, assignee: data.people.find((person) => person._id === row.assignee) })));
      },
      countDocuments: async (filter: Record<string, unknown>) => data.tasks.filter((row) => data.match(row, filter)).length,
    },
    Event: empty, Document: empty, Discussion: empty, Comment: empty, ChatGroupRecord: empty, ChatMessageRecord: empty,
  };
});
vi.mock("../backend/calendar/readFeed.ts", () => ({ readCalendarFeed: async () => ({ events: [], tasks: [] }) }));
vi.mock("../backend/projectAccess.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../backend/projectAccess.ts")>();
  return {
    ...real,
    accessibleProjectIds: async () => data.visible,
    projectAccess: async (id: string) => {
      const project = data.projects.find((row) => row._id === id && data.visible.includes(id));
      if (!project) throw new real.HttpError(404, "project not found");
      const root = "parentProject" in project ? data.program : project;
      const role = project.owner === data.own ? "OWNER" : "EMPLOYEE";
      return { project, root, role, archived: false, permissions: real.permissionsForProject(project.kind, project !== root, role) };
    },
  };
});

const handlers = new Map<string, RequestHandler>();
installProjectAnswerRoutes({ post: (path: string, handler: RequestHandler) => handlers.set(path, handler) } as unknown as Express);
const report = new Map<string, { passed: number; total: number }>();
const reportOnly = process.env.DAYMATE_EVAL_REPORT_ONLY === "1";
const evaluateGroq = process.env.DAYMATE_EVAL_GROQ === "1";
if (evaluateGroq) loadEnvironment();
const configuredModel = process.env.DAYMATE_GROQ_MODEL || "openai/gpt-oss-120b";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T02:00:00Z"));
  vi.stubEnv("DAYMATE_AI_PROVIDER", "");
  vi.stubEnv("DAYMATE_LOCAL_AI", "");
  vi.stubEnv("DAYMATE_OLLAMA_MODEL", "");
  data.calls.length = 0;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it.each(daymateEval)("$set/$group/$id", async (sample) => {
  const appWide = ["guide-scope", "guide-calendar", "denied", "duplicate-project"].includes(sample.id);
  const handler = handlers.get(appWide ? "/assistant/answers" : "/projects/:projectId/answers")!;
  const json = vi.fn<(result: ProjectAnswer) => void>();
  const req = { userId: data.own, params: appWide ? {} : { projectId: data.program._id },
    body: { question: sample.question, language: "vi", history: "history" in sample ? sample.history : [] } };
  await handler(req as unknown as Request, { json } as unknown as Response, vi.fn());
  const result = json.mock.calls[0][0];
  const sourceIds = result.sources.map((source) => source.id);
  const expectedSources = ["source" in sample && sample.source, "also" in sample && sample.also].filter(Boolean);
  const periodOk = sample.id !== "follow-up" || data.calls.some((query) => (query.dueAt as { $gte?: Date })?.$gte?.toISOString() === "2026-12-13T17:00:00.000Z");
  const assigneeOk = sample.id !== "work-named" || data.calls.some((query) => query.assignee === "an");
  const pass = sample.answer.test(result.answer ?? "") && expectedSources.every((id) => sourceIds.includes(String(id))) &&
    (!("noSources" in sample) || !sourceIds.length) && !sourceIds.includes("secret-task") && periodOk && assigneeOk;
  const key = `${sample.set}/${sample.group}`;
  const previous = report.get(key) ?? { passed: 0, total: 0 };
  report.set(key, { passed: previous.passed + Number(pass), total: previous.total + 1 });
  if (!pass && reportOnly) console.log(`MISS ${sample.id} ${JSON.stringify({ sources: sourceIds, answer: result.answer?.slice(0, 180) })}`);
  if (!reportOnly) expect(pass, `${JSON.stringify({ sourceIds, answer: result.answer })}`).toBe(true);
});

async function askCalendar(question: string, context: ProjectAnswerExchange[] = []) {
  const json = vi.fn<(result: ProjectAnswer) => void>();
  const req = { userId: data.own, params: {}, body: { question, language: "vi", flow: groundedAssistantFlow, context } };
  await handlers.get("/assistant/answers")!(req as unknown as Request, { json, setHeader: vi.fn() } as unknown as Response, vi.fn());
  return json.mock.calls[0][0];
}

it("starts a new afternoon meeting after the morning study request in the mobile conversation", async () => {
  vi.setSystemTime(new Date("2026-12-20T05:32:00Z"));
  const question = "Tạo lịch học lúc 9:00 ngày mai";
  const first = await askCalendar(question);
  const second = await askCalendar("Tạo cho tôi lịch họp lúc 1 giờ chiều đến 2 rưỡi chiều ngày mai",
    [{ question, answer: first.answer! }]);
  expect(first.eventDraft?.title).toBe("học");
  expect(second.eventDraft).toMatchObject({
    title: "họp", projectId: null, startsAt: "2026-12-21T06:00:00.000Z", endsAt: "2026-12-21T07:30:00.000Z",
  });
  expect(second.eventDraft?.requestId).not.toEqual(first.eventDraft?.requestId);
  expect(second.answer).not.toContain("60 phút");
});

it("completes the title, date and clock over multiple turns, then stops carrying the event", async () => {
  const turns: ProjectAnswerExchange[] = [];
  const ask = async (question: string) => {
    const result = await askCalendar(question, turns);
    turns.push({ question, answer: result.answer! });
    return result;
  };
  expect((await ask("Tạo cho tôi lịch học")).eventDraft).toBeUndefined();
  expect((await ask("Ngày mai")).answer).toContain("mấy giờ");
  expect((await ask("Từ 1 giờ đến 2 rưỡi chiều")).eventDraft).toMatchObject({
    title: "học", startsAt: "2026-12-10T06:00:00.000Z", endsAt: "2026-12-10T07:30:00.000Z",
  });
  expect((await ask("Tạo lịch lúc 9h ngày mai")).answer).toContain("tên");
  expect((await ask("Phỏng vấn thực tập")).eventDraft?.title).toBe("Phỏng vấn thực tập");
});

afterAll(() => console.log("DAYMATE_EVAL " + JSON.stringify(Object.fromEntries(report))));

it.skipIf(!evaluateGroq)("compares hosted models on indirect questions against synthetic DayMate records", async () => {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not configured");
  vi.stubEnv("DAYMATE_AI_PROVIDER", "groq");
  const scenarios = [
    { id: "guide", question: "Muốn cả nhóm nhìn phần mình đang trình chiếu khi họp hình thì bấm nút nào nhỉ?", scope: false,
      expectedTool: "search_daymate_help", expectedSource: "screen-share", answer: /chia se man hinh/u },
    { id: "work", question: "Bên mình còn đầu mục nào đang treo mà mình cần xử lý tiếp?", scope: false,
      expectedTool: "read_work", expectedSource: "my-task", answer: /sua lich/u },
    { id: "project", question: "Có thể cho mình biết đội mình đông tới mức nào không?", scope: true,
      expectedTool: "read_project", expectedSource: "program", answer: /\b(?:5|nam) thanh vien\b/u },
  ];
  const upstream = globalThis.fetch;
  for (const model of new Set([configuredModel, process.env.DAYMATE_EVAL_ALT_MODEL].filter((name): name is string => !!name))) {
    vi.stubEnv("DAYMATE_GROQ_MODEL", model);
    const observed: { status: number; model?: string; tool?: string; args?: unknown }[] = [];
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      const response = await upstream(url, options);
      const body = await response.clone().json().catch(() => null);
      const call = body?.choices?.[0]?.message?.tool_calls?.[0]?.function;
      let args;
      try { args = JSON.parse(call?.arguments); } catch { args = undefined; }
      observed.push({ status: response.status, model: body?.model, tool: call?.name, args });
      return response;
    });
    let passed = 0;
    for (const scenario of scenarios) {
      observed.length = 0;
      const json = vi.fn<(result: ProjectAnswer) => void>();
      const req = { userId: data.own, params: scenario.scope ? { projectId: data.program._id } : {},
        body: { question: scenario.question, language: "vi" } };
      await handlers.get(scenario.scope ? "/projects/:projectId/answers" : "/assistant/answers")!(
        req as unknown as Request, { json } as unknown as Response, vi.fn(),
      );
      const outcome = json.mock.calls[0][0];
      const call = observed.find(({ tool }) => tool === scenario.expectedTool);
      const args = call?.args as { assignee?: string; status?: string; period?: string; fields?: string[] } | undefined;
      const filtersMatch = scenario.id === "work" ? args?.assignee === "me" && args.status === "open" && args.period === "any"
        : scenario.id === "project" ? args?.fields?.includes("memberCount") : true;
      const ok = !!call && !!filtersMatch && scenario.answer.test(normalizeQuestion(outcome.answer ?? "")) &&
        outcome.sources.some(({ id }) => id === scenario.expectedSource);
      passed += Number(ok);
      console.log("GROQ_EVAL " + JSON.stringify({
        requested: model, id: scenario.id, ok, observed, sources: outcome.sources.map(({ id }) => id), generation: outcome.generation,
      }));
    }
    fetch.mockRestore();
    console.log(`GROQ_TOTAL ${model} ${passed}/${scenarios.length}`);
  }
}, 160_000);
