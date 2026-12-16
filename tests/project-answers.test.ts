import type { Express, Request, RequestHandler, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installProjectAnswerRoutes } from "../src/api/projects/answerRoutes.ts";
vi.mock("../src/api/projects/assistantAccess.ts", async (original) => ({
  ...await original<typeof import("../src/api/projects/assistantAccess.ts")>(), readAssistantLevel: async () => "confirm",
}));
import { projectContentPattern, rankProjectSources } from "../src/api/projects/answerSearch.ts";
import { answerDayMateHelp } from "../src/api/projects/dayMateHelp.ts";
import { groundedAssistantFlow, type ProjectAnswer, type ProjectAnswerExchange } from "../src/shared/projectAnswers.ts";
import { permissionsForProject } from "../src/api/projectAccess.ts";

const models = vi.hoisted(() => ({
  access: vi.fn(), aggregate: vi.fn(), findTasks: vi.fn(), countTasks: vi.fn(), findPosts: vi.fn(), visiblePosts: vi.fn(),
  findUsers: vi.fn(), findEvents: vi.fn(), findFiles: vi.fn(), findComments: vi.fn(), findGroups: vi.fn(),
  findProjects: vi.fn(), findMemberships: vi.fn(), accessibleProjectIds: vi.fn(), readCalendar: vi.fn(), findMessages: vi.fn(),
}));
vi.mock("../src/api/models.ts", () => ({
  Task: { aggregate: models.aggregate, find: models.findTasks, countDocuments: models.countTasks },
  Discussion: { find: models.findPosts, distinct: models.visiblePosts },
  User: { find: models.findUsers }, Event: { find: models.findEvents }, Comment: { find: models.findComments },
  Project: { find: models.findProjects },
  ProjectMember: { find: models.findMemberships },
  ChatGroupRecord: { find: models.findGroups }, ChatMessageRecord: { find: models.findMessages }, Document: { find: models.findFiles },
}));
vi.mock("../src/api/projectAccess.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/api/projectAccess.ts")>(),
  projectAccess: models.access,
  accessibleProjectIds: models.accessibleProjectIds,
}));
vi.mock("../src/api/calendar/readFeed.ts", () => ({ readCalendarFeed: models.readCalendar }));

const projectId = "507f1f77bcf86cd799439011";
const project = {
  _id: projectId, name: "Cổng nội bộ", description: "Một nơi để theo dõi yêu cầu phục vụ.",
  owner: "owner", members: ["owner", "member", "member"], createdAt: new Date("2026-12-05T17:30:00Z"),
};
const post = vi.fn<(path: string, handler: RequestHandler) => void>();
installProjectAnswerRoutes({ post } as unknown as Express);
const handlers = new Map(post.mock.calls);

async function ask(question: string, language: "en" | "vi", history: string[] = [], preferredName?: string, context: ProjectAnswerExchange[] = [], appWide = false, grounded = false) {
  const req = { userId: "member", params: appWide ? {} : { projectId },
    body: { question, language, history, preferredName, context, ...(grounded && { flow: groundedAssistantFlow }) } } as unknown as Request;
  const json = vi.fn<(result: ProjectAnswer) => void>();
  const route = handlers.get(appWide ? "/assistant/answers" : "/projects/:projectId/answers")!;
  await route(req, { json, setHeader: vi.fn() } as unknown as Response, vi.fn());
  return json.mock.calls[0][0];
}

function rows(items: unknown[] = []) {
  const query = {
    select: () => query, populate: () => query, sort: () => query,
    limit: () => query, lean: async () => items,
  };
  return query;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DAYMATE_AI_PROVIDER", "");
  models.access.mockResolvedValue({ project, permissions: { moderate: false } });
  models.aggregate.mockResolvedValue([{ total: 5, completed: 2 }]);
  models.findUsers.mockReturnValue(rows([{ _id: "owner", name: "An Trần" }]));
  models.findTasks.mockReturnValue(rows());
  models.countTasks.mockResolvedValue(0);
  models.findEvents.mockReturnValue(rows());
  models.findPosts.mockReturnValue(rows());
  models.visiblePosts.mockResolvedValue([]);
  models.findFiles.mockReturnValue(rows());
  models.findComments.mockReturnValue(rows());
  models.findGroups.mockReturnValue(rows());
  models.findMessages.mockReturnValue(rows());
  models.findProjects.mockReturnValue(rows());
  models.findMemberships.mockReturnValue(rows());
  models.accessibleProjectIds.mockResolvedValue([]);
  models.readCalendar.mockResolvedValue({ events: [], tasks: [] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function cloudOutput(...output: Record<string, unknown>[]) {
  return new Response(JSON.stringify({ status: "completed", output }));
}

function cloudCall(name: string, args: object) {
  return { type: "function_call", name, arguments: JSON.stringify(args), call_id: "call_1" };
}

function cloudReply(kind: string, answer: string, citations: number[] = []) {
  return { type: "message", content: [{ type: "output_text", text: JSON.stringify({ kind, answer, citations }) }] };
}

function enableMockCloud() {
  vi.stubEnv("DAYMATE_AI_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", "test-key-not-for-network");
  return vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected mock fetch"));
}

function enableMockGroq() {
  vi.stubEnv("DAYMATE_AI_PROVIDER", "groq");
  vi.stubEnv("GROQ_API_KEY", "mock-groq-key");
  vi.stubEnv("DAYMATE_GROQ_MODEL", "");
  return vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected mock fetch"));
}

function groqOutput(message: Record<string, unknown>, finishReason = "stop") {
  return new Response(JSON.stringify({ choices: [{ finish_reason: finishReason, message: { role: "assistant", ...message } }] }));
}

describe("project Q&A", () => {
  const plan = (steps: object[], followup = false, language = "en") =>
    groqOutput({ content: JSON.stringify({ steps, followup, language }) });

  it("batches data and app guidance before rendering either result", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(plan([
      { op: "project", scope: "selected", fields: ["memberCount", "progress"] },
      { op: "help", guide: "screen-share" },
    ]));
    const result = await ask("Tell me enough about the group and where to present my screen.", "en", [], undefined, [], false, true);
    expect(result.answer).toContain("The project has 2 members");
    expect(result.answer).toContain("2 of 5 tasks completed");
    expect(result.answer).toContain("Share your screen");
    expect(result.sources.map(({ id }) => id)).toContain("screen-share");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("lets a later read use the result of project discovery", async () => {
    const fetch = enableMockGroq();
    models.accessibleProjectIds.mockResolvedValue([projectId]);
    models.findProjects.mockReturnValue(rows([project]));
    fetch.mockResolvedValueOnce(plan([{ op: "projects", query: "Cổng nội bộ" }], true));
    fetch.mockResolvedValueOnce(plan([{ op: "project", scope: "Cổng nội bộ", fields: ["memberCount"] }]));
    const result = await ask("Find the Cổng nội bộ workspace and tell me how big it is.", "en", [], undefined, [], true, true);
    expect(result.answer).toContain("2 members");
    const messages = JSON.parse(String(fetch.mock.calls[1][1]?.body)).messages;
    expect(JSON.parse(messages[1].content).observations).toMatchObject([
      { query: { op: "projects", query: "Cổng nội bộ" }, state: "verified", data: expect.stringContaining("Cổng nội bộ") },
    ]);
    expect(models.access).toHaveBeenCalledExactlyOnceWith(projectId, "member");
  });

  it("uses the referenced project across a language switch and keeps valid reads from a partial plan", async () => {
    const fetch = enableMockGroq();
    const parent = { ...project, _id: "507f1f77bcf86cd799439019", name: "Ra mắt", kind: "hierarchical" };
    models.accessibleProjectIds.mockResolvedValue([projectId, parent._id]);
    models.findProjects.mockReturnValue(rows([parent]));
    models.access.mockResolvedValueOnce({ project, permissions: { moderate: false } });
    models.access.mockResolvedValueOnce({ project: parent, root: parent, role: "DIRECTOR",
      permissions: { manageProject: true }, archived: false });
    fetch.mockResolvedValueOnce(plan([
      { op: "project", scope: "selected", fields: ["viewerAccess"] },
      { op: "help", guide: false },
    ], false, "vi"));
    const result = await ask("Với dự án vừa nói tới, tôi làm được những gì?", "vi", [], undefined,
      [{ question: 'Switch to program "Ra mắt".', answer: "I found the program." }], false, true);
    expect(models.access).toHaveBeenLastCalledWith(parent._id, "member");
    expect(result.answer).toContain("Chủ dự án tổng");
    expect(result.answer).toContain("chưa hoàn tất");
    expect(result.sources[0]).toMatchObject({ id: parent._id, projectTab: "members" });
  });

  it("denies a model-provided project name outside the authorized directory", async () => {
    const fetch = enableMockGroq();
    models.findProjects.mockReturnValue(rows([project]));
    fetch.mockResolvedValueOnce(plan([{ op: "project", scope: "Restricted", fields: ["members"] }]));
    const result = await ask("What's in that other space?", "en", [], undefined, [], true, true);
    expect(result.sources).toEqual([]);
    expect(result.answer).toContain("projects you can access");
    expect(models.access).not.toHaveBeenCalled();
    expect(models.findUsers).not.toHaveBeenCalled();
  });

  it("labels a failed read while keeping the results of other planned reads", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(plan([
      { op: "work", status: "open", assignee: "me", scope: "all" },
      { op: "help", guide: "reminders" },
    ], false, "vi"));
    models.findProjects.mockReturnValue(rows([project]));
    models.aggregate.mockRejectedValueOnce(new Error("DB unavailable"));
    const result = await ask("Nói giúp mình về phần việc và cách xem nhắc hẹn.", "vi", [], undefined, [], true, true);
    expect(result.answer).toContain("chưa tra được do lỗi hệ thống");
    expect(result.answer).not.toContain("không có công việc");
    expect(result.sources.map(({ id }) => id)).toEqual(["reminders"]);
  });

  it("does not call the old provider a second time when planning gets rate limited", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const result = await ask("How do I sync Google Calendar?", "en", [], undefined, [], true, true);
    expect(result.sources.map(({ id }) => id)).toEqual(["google-calendar"]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("finds the actual URL only after applying project, chat, sender, and relative date filters", async () => {
    const fetch = enableMockGroq();
    models.findUsers.mockReturnValue(rows([{ _id: "an", name: "An" }]));
    models.findGroups.mockReturnValue(rows([{ groupId: "marketing", name: "Marketing" }, { groupId: "other", name: "Development" }]));
    models.findMessages.mockReturnValue(rows([
      { _id: "old", groupId: "marketing", messageId: "old", sender: "an", body: "Báo giá https://example.test/old", timestamp: 1, attachments: [] },
      { _id: "new", groupId: "marketing", messageId: "new", sender: "an", body: "Báo giá https://example.test/new.", timestamp: 2, attachments: [] },
    ]));
    const result = await ask('Tìm link báo giá mới nhất do An gửi trong kênh "Marketing" hôm nay', "vi");
    expect(result.sources).toMatchObject([{ id: "new", url: "https://example.test/new", channelId: "marketing" }]);
    expect(result.answer).toContain("https://example.test/new");
    expect(models.findMessages).toHaveBeenCalledWith(expect.objectContaining({
      project: projectId, groupId: { $in: ["marketing"] }, sender: "an",
      $or: [{ sender: "member" }, { receiver: "member" }], recalledAt: null, hiddenFor: { $ne: "member" },
      timestamp: { $gte: expect.any(Number), $lt: expect.any(Number) },
    }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("backs a model-planned shared URL with the requested channel, sender, and dates", async () => {
    const fetch = enableMockGroq();
    models.findUsers.mockReturnValue(rows([{ _id: "an", name: "An" }]));
    models.findGroups.mockReturnValue(rows([{ groupId: "marketing", name: "Marketing" }]));
    models.findMessages.mockReturnValue(rows([{
      _id: "matching", groupId: "marketing", messageId: "matching", sender: "an",
      body: "Báo giá https://example.test/quotation", timestamp: Date.parse("2026-12-06T10:00:00Z"), attachments: [],
    }]));
    fetch.mockResolvedValueOnce(plan([{
      op: "records", kind: "link", query: "quotation", channel: "Marketing", by: "An",
      from: "2026-12-06", through: "2026-12-06", latest: true,
    }]));
    const result = await ask("Can you recover An's latest quote from Marketing on 6 December?", "en", [], undefined, [], false, true);
    expect(result.sources).toMatchObject([{ id: "matching", url: "https://example.test/quotation" }]);
    expect(models.findMessages).toHaveBeenCalledWith(expect.objectContaining({
      project: projectId, groupId: { $in: ["marketing"] }, sender: "an", hiddenFor: { $ne: "member" },
      timestamp: { $gte: Date.parse("2026-12-05T17:00:00Z"), $lt: Date.parse("2026-12-06T17:00:00Z") },
    }));
  });

  it("keeps verified project data when a Groq turn runs out of quota after the lookup", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [{
      id: "member_count", type: "function", function: { name: "read_project", arguments: '{"fields":["memberCount"]}' },
    }] }, "tool_calls"));
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const result = await ask("How large is the team behind this?", "en");
    expect(result.answer).toContain("2 members");
    expect(result.sources).toMatchObject([{ id: projectId, projectTab: "members" }]);
  });

  it("reports a failed section independently and preserves the verified section", async () => {
    models.aggregate.mockRejectedValueOnce(new Error("temporary database failure"));
    const result = await ask("Tôi được giao việc nào và làm sao để bật nhắc nhở?", "vi");
    expect(result.answer).toContain("Hiện chưa tra được");
    expect(result.answer).not.toContain("không có công việc");
    expect(result.sources).toMatchObject([{ kind: "help", id: "reminders" }]);
  });

  const childId = "507f1f77bcf86cd799439012";
  const team = { ...project, kind: "hierarchical", name: "App đăng ký lịch học", members: ["owner", "member", "phone"] };
  const child = { _id: childId, name: "Mobile", parentProject: projectId, manager: "member", members: ["member", "phone"] };

  function mockProgram() {
    models.access.mockResolvedValue({ project: team, root: team, role: "DIRECTOR", permissions: { moderate: false } });
    models.accessibleProjectIds.mockResolvedValue([projectId, childId]);
    models.findProjects.mockReturnValue(rows([child]));
  }

  it.each([
    ["Tôi hiện có được giao task nào không", "vi"],
    ['Tôi hiện có được giao task nào trong dự án "App đăng ký lịch" này không', "vi"],
    ["Minh da duoc giao bao nhieu cong viec", "vi"],
    ["What tasks am I assigned?", "en"],
    ["Do I have any assignments right now?", "en"],
  ] as const)("reads live assignments for the signed-in viewer when asked %s", async (question, language) => {
    mockProgram();
    const fetch = enableMockGroq();
    models.aggregate.mockResolvedValue([{
      counts: [{ _id: "member", count: 1, done: 0 }],
      samples: [{ _id: "calendar-task", title: "Sửa lịch", project: childId, assignee: "member", status: "doing" }],
    }]);
    const result = await ask(question, language);
    expect(result.answer).toContain("Sửa lịch · Mobile");
    expect(result.sources[0]).toMatchObject({ kind: "task", id: "calendar-task", projectId: childId });
    expect(models.aggregate.mock.calls[0][0][0]).toEqual({
      $match: { project: { $in: [projectId, childId] }, assignee: "member" },
    });
    expect(models.findProjects).toHaveBeenCalledWith({ _id: { $in: [projectId, childId] }, parentProject: projectId, deletedAt: null });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the team's headcount, roles and assignments in one scoped report", async () => {
    mockProgram();
    models.findUsers.mockReturnValue(rows([
      { _id: "owner", name: "tablet" }, { _id: "member", name: "laptop" }, { _id: "phone", name: "phone" },
    ]));
    models.findMemberships.mockReturnValue(rows([{ project: childId, user: "member", role: "MANAGER" }]));
    models.aggregate.mockResolvedValue([{
      counts: [{ _id: "member", count: 2, done: 1 }],
      samples: [{ _id: "calendar-task", title: "Đăng ký lịch", project: childId, assignee: "member", status: "doing" }],
    }]);
    const result = await ask("Tôi muốn biết dự án App đăng ký lịch học này có bao nhiêu thành viên và chức vụ, tasks của từng người trong dự án này", "vi");
    expect(result.answer).toContain("3 thành viên");
    expect(result.answer).toContain("tablet · Chủ dự án tổng");
    expect(result.answer).toContain("laptop · Thành viên · Phụ trách Mobile · 2 công việc");
    expect(result.answer).toContain("phone · Thành viên · 0 công việc");
    expect(result.answer).toContain("Đăng ký lịch · Mobile");
  });

  it("answers a follow-up about overdue assignments with an exact empty result", async () => {
    mockProgram();
    models.aggregate.mockResolvedValue([{ counts: [], samples: [] }]);
    const result = await ask("Còn việc quá hạn?", "vi", ["Tôi hiện có được giao task nào không"]);
    expect(result.answer).toContain("Bạn không có công việc nào được giao quá hạn");
    expect(models.aggregate.mock.calls[0][0][0].$match).toMatchObject({
      assignee: "member", status: { $ne: "done" }, dueAt: { $lt: expect.any(Date) },
    });
  });

  it("allows own assignments and DayMate help from the standalone assistant", async () => {
    models.accessibleProjectIds.mockResolvedValue([childId]);
    models.findProjects.mockReturnValue(rows([child]));
    models.aggregate.mockResolvedValue([{
      counts: [{ _id: "member", count: 1, done: 0 }],
      samples: [{ _id: "task", title: "Calendar import", project: childId, assignee: "member", status: "todo" }],
    }]);
    const appWide = (question: string) => ask(question, "en", [], undefined, [], true);
    expect(await appWide("What tasks am I assigned?")).toMatchObject({
      answer: expect.stringContaining("All projects you can access"),
      sources: [{ id: "task", projectId: childId }, { kind: "task_list", id: "my-tasks" }],
    });
    expect(await appWide("How do I sync Google Calendar?")).toMatchObject({
      sources: [{ kind: "help", id: "google-calendar" }],
    });
    expect(models.access).not.toHaveBeenCalled();
    expect(models.aggregate.mock.calls[0][0][0]).toEqual({ $match: { project: childId, assignee: "member" } });
  });

  it("resolves a named visible project from the standalone assistant and declines unknown scopes", async () => {
    models.accessibleProjectIds.mockResolvedValue([projectId]);
    models.findProjects.mockReturnValue(rows([project]));
    const appWide = (question: string) => ask(question, "en", [], undefined, [], true);
    expect(await appWide('Who leads the project "Cổng nội bộ"?')).toMatchObject({
      sources: [{ id: projectId, projectTab: "members" }],
    });
    expect(await appWide('Who leads the project "Private workspace"?')).toMatchObject({
      answer: expect.stringContaining("couldn't find a project"),
      sources: [],
    });
    expect(models.access).toHaveBeenCalledExactlyOnceWith(projectId, "member");
  });

  it("lets the model plan an indirect question but uses verified records for the reply", async () => {
    mockProgram();
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [{
      id: "call_pending", type: "function", function: { name: "read_work", arguments: '{"assignee":"me","status":"open","period":"any"}' },
    }] }, "tool_calls"));
    models.aggregate.mockResolvedValue([{ counts: [], samples: [] }]);
    const result = await ask("Anything still sitting with me?", "en");
    expect(result).toMatchObject({ generation: "summary", answer: expect.stringContaining("no tasks assigned to you (unfinished)") });
    expect(models.aggregate.mock.calls[0][0][0].$match).toMatchObject({ assignee: "member", status: { $ne: "done" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("uses the signed-in calendar feed outside any project, including imported events", async () => {
    const fetch = enableMockGroq();
    models.readCalendar.mockResolvedValue({
      events: [{ _id: "google:primary:meeting", startsAt: new Date("2026-12-10T03:00:00Z"), title: "Review agenda", location: "Campus", allDay: false }],
      tasks: [{ _id: "completed", status: "done", dueAt: new Date("2026-12-10T03:30:00Z"), project: projectId }],
    });
    const result = await ask("Lịch của tôi hôm nay có gì?", "vi", [], undefined, [], true);
    expect(result.answer).toContain("Review agenda");
    expect(result.sources).toMatchObject([{ id: "google:primary:meeting", kind: "event" }, { kind: "event_list", id: "calendar" }]);
    expect(models.readCalendar).toHaveBeenCalledExactlyOnceWith("member", expect.any(Date), expect.any(Date), false);
    const [, from, to] = models.readCalendar.mock.calls[0];
    expect(+to - +from).toBe(86_400_000);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("answers the reported video call question from DayMate help without a provider or a project record search", async () => {
    const fetch = enableMockGroq();
    const result = await ask("Làm như thế nào để dùng chức năng Video Call trong app DayMate này", "en");
    expect(result).toMatchObject({
      generation: "summary",
      sources: [{ kind: "help", id: "group-call", guideDestination: { area: "project", tab: "chat" } }],
    });
    expect(result.answer).toContain("Các thành viên khác mở cùng kênh");
    expect(result.answer).toContain("Bật camera");
    expect(models.findTasks).not.toHaveBeenCalled();
    expect(models.findGroups).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["Where’s the camera button to join the project call?", "group-call", "camera icon"],
    ["Lam sao de goi video?", "group-call", "Bật camera"],
    ["How do I get Google Tasks into DayMate?", "google-calendar", "Grant Google Tasks access"],
    ["Tôi đổi ngôn ngữ ở đâu?", "language", "Ngôn ngữ ứng dụng"],
    ["Làm sao để tự rời dự án?", "project-members", "Rời nhóm"],
    ["How can I download a file someone sent?", "documents", "Download on Android"],
    ["What features are there in DayMate?", "app-overview", "Calendar"],
  ])("finds the right guide for %s", async (question, id, expectedText) => {
    const result = await ask(question, "en");
    expect(result.sources[0]).toMatchObject({ kind: "help", id });
    expect(result.answer).toContain(expectedText);
  });

  it("connects a short follow-up to an earlier app help question", async () => {
    const result = await ask("Còn chia sẻ màn hình?", "vi", ["Làm sao để gọi video?"]);
    expect(result.sources[0]).toMatchObject({ kind: "help", id: "screen-share" });
    expect(result.answer).toContain("Dừng chia sẻ");
  });

  it("keeps a question about an actual task called Video Call grounded in project records", async () => {
    models.findTasks.mockReturnValue(rows([{
      _id: "call-task", title: "Video Call", status: "doing", description: "", assignee: { _id: "member", name: "Bình" },
    }]));
    const result = await ask('Who is assigned to "Video Call"?', "en");
    expect(result.answer).toContain("Assignee: Bình");
    expect(result.sources[0]).toMatchObject({ kind: "task", id: "call-task" });
    expect(models.findTasks).toHaveBeenCalledWith(expect.objectContaining({ project: projectId }));
  });

  it("tells apart the budget amount and the steps for changing it", async () => {
    const amount = await ask("What is our project budget?", "en");
    expect(amount.answer).toContain("Planned budget");
    expect(amount.sources[0]).toMatchObject({ kind: "project", projectTab: "resources" });
    const steps = await ask("Where can I change the project budget?", "en");
    expect(steps.answer).toContain("Resources");
    expect(steps.sources[0]).toMatchObject({ kind: "help", id: "project-resources" });
  });

  it("gives Groq the app help tool for an indirect question and returns a navigable citation", async () => {
    const fetch = enableMockGroq();
    const call = {
      id: "call_screen", type: "function",
      function: { name: "search_daymate_help", arguments: '{"query":"screen-share"}' },
    };
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "tool_use_failed" } }), { status: 400 }));
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [call] }, "tool_calls"));
    fetch.mockResolvedValueOnce(groqOutput({
      content: '{"answer":"Choose Share screen in the call controls.","kind":"help","citations":[1]}',
    }));
    const result = await ask("I want the others to see what I am doing on my phone.", "en");
    expect(result).toMatchObject({
      generation: "answered",
      answer: "Choose Share screen in the call controls.",
      sources: [{ kind: "help", id: "screen-share", guideDestination: { area: "project", tab: "chat" } }],
    });
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({ temperature: 0, tool_choice: "auto" });
    const request = JSON.parse(String(fetch.mock.calls[2][1]?.body));
    expect(request).not.toHaveProperty("tools");
    expect(JSON.parse(request.messages.at(-1).content).sources[0].text).toContain("confirm the system prompt");
    expect(models.findTasks).not.toHaveBeenCalled();
  });

  it("uses a retrieved guide when the provider cannot synthesize the answer", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [{
      id: "call_screen", type: "function",
      function: { name: "search_daymate_help", arguments: '{"query":"screen-share"}' },
    }] }, "tool_calls"));
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const result = await ask("I want the others to see what I am doing on my phone.", "en");
    expect(result).toMatchObject({
      generation: "summary",
      answer: expect.stringContaining("confirm the system prompt"),
      sources: [{ kind: "help", id: "screen-share" }],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("answers the signed-in program owner's role directly even when chat and cloud history contain a contradictory identity", async () => {
    const program = { ...project, name: "Kiểm thử giao diện", kind: "hierarchical", owner: "member" };
    models.access.mockResolvedValue({
      project: program, root: program, role: "DIRECTOR", archived: false,
      permissions: permissionsForProject("hierarchical", false, "DIRECTOR"),
    });
    const fetch = enableMockGroq();
    const response = await ask("Tôi có vai trò và quyền gì trong dự án Kiểm thử giao diện này", "en", [], "laptop", [
      { question: "Tôi là ai?", answer: "Bạn là thành viên trong dự án con." },
    ]);
    expect(response.generation).toBe("summary");
    expect(response.answer).toContain("Vai trò của bạn trong dự án tổng “Kiểm thử giao diện” là Chủ dự án tổng.");
    expect(response.answer).toContain("Tạo dự án con");
    expect(response.answer).toContain("Chỉnh quyền của thành viên");
    expect(response.answer).not.toContain("laptop");
    expect(response.sources).toEqual([expect.objectContaining({ id: projectId, projectTab: "members" })]);
    expect(fetch).not.toHaveBeenCalled();
    expect(models.findUsers).not.toHaveBeenCalled();
  });

  it("distinguishes program ownership from an empty subproject list", async () => {
    const program = { ...project, kind: "hierarchical", owner: "member" };
    models.access.mockResolvedValue({
      project: program, root: program, role: "DIRECTOR", archived: false,
      permissions: permissionsForProject("hierarchical", false, "DIRECTOR"),
    });
    const fetch = enableMockGroq();
    const response = await ask("Có dự án con nào không?", "vi");
    expect(response.answer).toBe("Dự án tổng này chưa có dự án con. Bạn có quyền tạo dự án con. [1]");
    expect(response.sources[0].projectTab).toBe("children");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses effective overrides for a member and applies read-only restrictions to a lead", async () => {
    const child = { ...project, kind: "hierarchical", parentProject: "root" };
    models.access.mockResolvedValue({
      project: child, role: "EMPLOYEE", archived: false,
      permissions: { ...permissionsForProject("hierarchical", true, "EMPLOYEE"), pinMessages: true },
    });
    const member = await ask("What permissions do I have?", "en");
    expect(member.answer).toContain("is Member.");
    expect(member.answer).toContain("Pin or unpin messages");
    expect(member.answer).not.toContain("Edit member permissions");
    expect(member.answer).not.toContain("Create subprojects");
    models.access.mockResolvedValue({
      project: child, role: "MANAGER", archived: true,
      permissions: permissionsForProject("hierarchical", true, "MANAGER"),
    });
    expect((await ask("What is my role?", "en")).answer).toMatch(/is Project lead[\s\S]*read-only/u);
    expect((await ask("What permissions do I have?", "en")).answer).not.toContain("create tasks");
  });

  it("lets cloud classify an indirect access question while only using verified DayMate role and permissions in the reply", async () => {
    const child = { ...project, kind: "hierarchical", parentProject: "parent", members: ["someone-else"] };
    models.access.mockResolvedValue({
      project: child, role: "DIRECTOR", archived: false,
      permissions: permissionsForProject("hierarchical", true, "DIRECTOR"),
    });
    const fetch = enableMockGroq();
    const call = { type: "function", id: "viewer", function: { name: "read_project", arguments: '{"fields":["viewerAccess"]}' } };
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [call] }, "tool_calls"));
    fetch.mockResolvedValueOnce(groqOutput({ content: '{"answer":"You are a member","kind":"viewer_access","citations":[1]}' }));
    const result = await ask("Where do I sit in the hierarchy around here?", "en");
    expect(result.answer).toContain("is Program owner.");
    expect(result.answer).toContain("your account must be in its roster");
    expect(result.answer).toContain("Add members from the parent program");
    expect(result.answer).not.toContain("Pin or unpin messages");
    const transcript = JSON.parse(String(fetch.mock.calls[1][1]?.body));
    expect(JSON.parse(transcript.messages.at(-1).content).viewer).toMatchObject({ role: "DIRECTOR", scope: "subproject", enrolled: false });
  });

  it("uses Groq's tool calling format and returns a real scoped project citation", async () => {
    const fetch = enableMockGroq();
    const call = { type: "function", id: "call_members", function: { name: "read_project", arguments: '{"fields":["memberCount"]}' } };
    fetch.mockResolvedValueOnce(groqOutput({ tool_calls: [call], content: null }, "tool_calls"));
    fetch.mockResolvedValueOnce(groqOutput({ content: JSON.stringify({ answer: "There are two members.", kind: "project", citations: [1] }) }));
    const result = await ask("How big is our crew here?", "en");
    expect(result).toMatchObject({
      answer: "There are two members.", generation: "answered", sources: [{ id: projectId, projectTab: "members" }],
    });
    const requests = fetch.mock.calls.map(([url, init]) => {
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      expect(init?.headers).toMatchObject({ Authorization: "Bearer mock-groq-key" });
      return JSON.parse(String(init?.body));
    });
    expect(requests[0]).toMatchObject({ model: "openai/gpt-oss-120b", parallel_tool_calls: false });
    expect(requests[0].tools).toContainEqual(expect.objectContaining({ type: "function", function: expect.objectContaining({ name: "read_project" }) }));
    expect(requests[0]).not.toHaveProperty("store");
    expect(requests[0]).not.toHaveProperty("response_format");
    expect(requests[1].messages.at(-2)).toMatchObject({ role: "assistant", tool_calls: [call] });
    const toolResult = requests[1].messages.at(-1);
    expect(toolResult).toMatchObject({ role: "tool", tool_call_id: "call_members" });
    expect(JSON.parse(toolResult.content).sources[0].text).toContain("2 members");
  });

  it("retries a malformed Groq reply in JSON mode without enabling tools again", async () => {
    const fetch = enableMockGroq();
    fetch.mockResolvedValueOnce(groqOutput({ content: "Happy to help." }));
    fetch.mockResolvedValueOnce(groqOutput({ content: '{"answer":"Happy to help.","kind":"conversation","citations":[]}' }));
    expect(await ask("Give me a pep talk.", "en")).toMatchObject({ answer: "Happy to help.", generation: "conversation" });
    const retry = JSON.parse(String(fetch.mock.calls[1][1]?.body));
    expect(retry.response_format).toEqual({ type: "json_object" });
    expect(retry).not.toHaveProperty("tools");
  });

  it("falls back to DayMate data on Groq quota errors without calling OpenAI", async () => {
    const fetch = enableMockGroq();
    vi.stubEnv("OPENAI_API_KEY", "unused-openai-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect(await ask("How many people in this project?", "en")).toMatchObject({
      answer: "The project has 2 members. [1]", generation: "summary",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/chat/completions");
  });

  it("answers the screenshot wording through the built-in fallback even without cloud configuration", async () => {
    vi.stubEnv("DAYMATE_AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected mock fetch"));
    expect(await ask("How many people in this project", "en")).toMatchObject({
      answer: "The project has 2 members. [1]", sources: [{ projectTab: "members" }],
    });
    expect((await ask("Can you show me the main content of this project ?", "en")).answer).toContain(project.description);
    expect(await ask("What can you help me ?", "en")).toMatchObject({
      generation: "conversation", sources: [], answer: expect.stringContaining("I can help you check progress"),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lets the cloud assistant choose a data tool for an unfamiliar paraphrase and uses the real source", async () => {
    const fetch = enableMockCloud();
    const reasoning = { type: "reasoning", id: "rs_1", encrypted_content: "test-encrypted-reasoning", summary: [] };
    fetch.mockResolvedValueOnce(cloudOutput(reasoning, cloudCall("read_project", { fields: ["memberCount"] })));
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("project", "Two people are on this project.", [1])));
    const context = [{ question: "Can you help plan my kickoff?", answer: "Sure. Which part should we start with?" }];
    const result = await ask("What's the headcount we're working with over here?", "en", [], undefined, context);
    expect(result).toMatchObject({ answer: "Two people are on this project.", generation: "answered",
      sources: [{ id: projectId, projectTab: "members", excerpt: "The project has 2 members." }] });
    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(request?.headers).toMatchObject({ Authorization: "Bearer test-key-not-for-network" });
    const body = JSON.parse(String(request?.body));
    expect(body).toMatchObject({ store: false, parallel_tool_calls: false });
    expect(JSON.parse(body.input[0].content).conversation).toEqual(context);
    const sentInput = JSON.parse(String(fetch.mock.calls[1][1]?.body)).input;
    expect(sentInput).toContainEqual(reasoning);
    expect(sentInput.at(-1)).toMatchObject({ type: "function_call_output", call_id: "call_1" });
    expect(JSON.parse(sentInput.at(-1).output).sources[0].text).toContain("2 members");
  });

  it("narrows weekly progress to completed project tasks and returns an exact count", async () => {
    const fetch = enableMockCloud();
    fetch.mockResolvedValueOnce(cloudOutput(cloudCall("search_project", {
      kind: "task", query: "", status: "done", assignee: "me", from: "2026-12-07", through: "2026-12-13", date_field: "completed",
    })));
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("project", "You completed three tasks this week.", [1])));
    models.countTasks.mockResolvedValue(3);
    const result = await ask("Fill me in on what I got across the line this week.", "en");
    const filter = { project: projectId, assignee: "member", status: "done", completedAt: {
      $gte: new Date("2026-12-06T17:00:00Z"), $lte: new Date("2026-12-13T16:59:59.999Z"),
    } };
    expect(models.findTasks).toHaveBeenCalledWith(filter);
    expect(models.countTasks).toHaveBeenCalledWith(filter);
    expect(models.findPosts).not.toHaveBeenCalled();
    expect(result.sources[0].excerpt).toBe("3 tasks match the filters.");
  });

  it("rejects extra project scope and an unavailable draft tool without querying across projects", async () => {
    const fetch = enableMockCloud();
    fetch.mockResolvedValueOnce(cloudOutput(cloudCall("search_project", {
      kind: "task", query: "", status: null, assignee: null, from: null, through: null, date_field: null, projectId: "another-team",
    })));
    fetch.mockResolvedValueOnce(cloudOutput({ ...cloudCall("prepare_task_draft", { title: "Transfer", description: "" }), call_id: "call_2" }));
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("clarification", "I can help with the project you currently have open.")));
    expect((await ask("Review another team and make a task for me.", "en")).taskDraft).toBeUndefined();
    const requests = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(requests[0].tools.map((entry: { name: string }) => entry.name)).not.toContain("prepare_task_draft");
    expect(JSON.parse(requests[1].input.at(-1).output)).toMatchObject({ error: "Invalid search arguments.", sources: [] });
    expect(JSON.parse(requests[2].input.at(-1).output)).toMatchObject({ error: "Tool unavailable.", sources: [] });
    expect(models.findTasks).not.toHaveBeenCalled();
  });

  it("returns a reviewable draft for a permitted user without creating a task", async () => {
    models.access.mockResolvedValue({ project, archived: false, permissions: { manageProject: true } });
    const fetch = enableMockCloud();
    const draft = { title: "Review the kickoff", description: "Collect open questions." };
    fetch.mockResolvedValueOnce(cloudOutput(cloudCall("prepare_task_draft", draft)));
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("task_draft", "I prepared the draft for you.")));
    expect(await ask("Put together a follow-up task for the kickoff.", "en")).toMatchObject({ taskDraft: draft });
    const output = JSON.parse(String(fetch.mock.calls[1][1]?.body)).input.at(-1);
    expect(JSON.parse(output.output)).toMatchObject({ draftReadyForUserReview: true, saved: false });
  });

  it("falls back to verified DayMate data when the provider cites a missing source", async () => {
    const fetch = enableMockCloud();
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("project", "The project has 48 members.", [4])));
    expect(await ask("How many people in this project", "en")).toMatchObject({
      generation: "summary", answer: "The project has 2 members. [1]",
    });
  });

  it("filters database candidates before taking the most recent rows", async () => {
    const fetch = enableMockCloud();
    fetch.mockResolvedValueOnce(cloudOutput(cloudCall("search_project", {
      kind: "task", query: "handover", status: null, assignee: null, from: null, through: null, date_field: null,
    })));
    fetch.mockResolvedValueOnce(cloudOutput(cloudReply("project", "The handover checklist is open.", [1])));
    models.findTasks.mockReturnValue(rows([{ _id: "old", title: "Danh sách bàn giao", status: "todo", description: "" }]));
    expect((await ask("Where is the handover checklist?", "en")).sources[0].id).toBe("old");
    expect(models.findTasks).toHaveBeenCalledWith({
      project: projectId, $and: [{ $or: [{ title: expect.any(RegExp) }, { description: expect.any(RegExp) }] }],
    });
    expect(projectContentPattern("handover")?.test("BÀN GIAO")).toBe(true);
    expect(projectContentPattern(".*(handover)")?.test("General")).toBe(false);
  });

  it("handles the short greeting, introduction and assistant name from a real chat without loading project content", async () => {
    expect(await ask("Hi", "en")).toMatchObject({ generation: "conversation", sources: [], answer: expect.stringContaining("Hi!") });
    expect(await ask("Hi, Im Nam", "vi")).toMatchObject({
      generation: "conversation", sources: [], preferredName: "Nam", answer: expect.stringContaining("Hi, Nam!"),
    });
    expect(await ask("Bạn tên là gì vậy", "en")).toMatchObject({
      generation: "conversation", sources: [], answer: expect.stringContaining("Mình là trợ lý DayMate."),
    });
    expect(models.findTasks).not.toHaveBeenCalled();
    expect(models.findPosts).not.toHaveBeenCalled();
    expect(models.findEvents).not.toHaveBeenCalled();
  });

  it("keeps a name in this chat and responds to a request to forget it", async () => {
    expect(await ask("Bạn có nhớ mình tên gì không?", "en", [], "Nam Nguyễn")).toMatchObject({
      generation: "conversation", sources: [], answer: "Bạn muốn mình gọi bạn là Nam Nguyễn.",
    });
    expect(await ask("Forget my name", "vi", [], "Nam Nguyễn")).toMatchObject({
      generation: "conversation", sources: [], preferredName: null, answer: "Got it. I’ll stop using that name in this chat.",
    });
  });

  it("answers shorthand identity and open-ended app questions without returning the onboarding guide", async () => {
    const gateway = enableMockGroq();
    expect(await ask("Hi, What are u", "vi")).toMatchObject({
      generation: "conversation", sources: [], answer: expect.stringContaining("I’m the DayMate assistant."),
    });
    expect(await ask("What can I do ?", "vi", ["Hi, What are u"])).toMatchObject({
      generation: "conversation", sources: [], answer: expect.stringContaining("Start in Calendar"),
    });
    expect(gateway).not.toHaveBeenCalled();
  });

  it("points workload and baseline questions to their current Plan views", () => {
    expect(answerDayMateHelp("How do I set weekly capacity for workload?", "", "en")).toMatchObject({
      answer: expect.stringContaining("Plan → Workload"), sources: [{ id: "project-workload" }],
    });
    expect(answerDayMateHelp("Chốt kế hoạch gốc như thế nào?", "", "vi")).toMatchObject({
      answer: expect.stringContaining("Kế hoạch → Dòng thời gian"), sources: [{ id: "schedule-baseline" }],
    });
  });

  it("answers a project question after a greeting and keeps the reply language of the question", async () => {
    expect(await ask("Hi, Im Nam. Ai phụ trách dự án này?", "en")).toMatchObject({
      preferredName: "Nam", generation: "summary",
      answer: "Chào Nam!\n\nNgười phụ trách dự án là An Trần. [1]",
      sources: [{ projectTab: "members" }],
    });
  });

  it("keeps project follow-ups connected across a casual turn", async () => {
    models.findTasks.mockReturnValue(rows([{
      _id: "task", title: "Kiểm thử Mobile", status: "doing", description: "",
      dueAt: new Date("2026-12-10T01:00:00Z"),
    }]));
    const result = await ask("And the deadline?", "en", ['Who is assigned to "Kiểm thử Mobile"?', "Thanks!"]);
    expect(result.answer).toContain("10 December 2026");
    expect(result.sources[0]).toMatchObject({ kind: "task", id: "task" });
  });

  it("answers the English overview question from the current project without searching chat or calling a model", async () => {
    const result = await ask("What is this project?", "en");
    expect(result).toEqual({
      answer: `Cổng nội bộ\n\n${project.description}\n\n2 of 5 tasks completed. [1]`,
      generation: "summary",
      sources: [{ id: projectId, kind: "project", projectTab: "overview", title: project.name, excerpt: project.description }],
    });
    expect(models.aggregate.mock.calls[0][0][0]).toEqual({ $match: { project: projectId } });
    expect(models.findTasks).not.toHaveBeenCalled();
    expect(models.findPosts).not.toHaveBeenCalled();
  });

  it("answers an overview in Vietnamese even for a project with no description or tasks", async () => {
    models.access.mockResolvedValue({ project: { ...project, description: " " }, permissions: {} });
    models.aggregate.mockResolvedValue([]);
    expect((await ask("Dự án này làm gì?", "vi")).answer)
      .toBe("Cổng nội bộ\n\nDự án này chưa có mô tả.\n\nDự án này chưa có công việc. [1]");
  });

  it("checks project access before reading its summary", async () => {
    models.access.mockRejectedValue(new Error("project access denied"));
    await expect(ask("What is this project?", "en")).rejects.toThrow("project access denied");
    expect(models.aggregate).not.toHaveBeenCalled();
  });

  it("reports an empty overdue list as an answer, scoped to tasks due this week", async () => {
    expect(await ask("Tuần này có việc nào trễ hạn không?", "vi")).toEqual({
      answer: "Không có công việc quá hạn trong số các việc đến hạn tuần này.",
      generation: "summary",
      sources: [],
    });
    expect(models.findTasks).toHaveBeenCalledWith({
      project: projectId,
      status: { $ne: "done" },
      dueAt: { $gte: expect.any(Date), $lt: expect.any(Date) },
    });
    expect(models.findPosts).not.toHaveBeenCalled();
  });

  it("reads the real lead and creation time even when the question wording or language changes", async () => {
    const lead = await ask("Who is the leader of this project?", "en");
    expect(lead).toMatchObject({
      answer: "The project lead is An Trần. [1]",
      generation: "summary", sources: [{ projectTab: "members" }],
    });
    expect(models.findUsers).toHaveBeenCalledWith({ _id: { $in: ["owner"] } });
    const date = await ask("Dự án này được tạo lúc nào", "vi");
    expect(date.answer).toContain("6 tháng 12, 2026");
    expect(date.answer).toContain("00:30");
    expect(date.answer).toContain("giờ Việt Nam");
    expect(date.sources[0]).toMatchObject({ projectTab: "overview" });
    expect((await ask("And when was it created?", "en", ["Who is the leader?"])).answer).toContain("6 December 2026");
  });

  it("keeps the subproject lead and parent owner distinct", async () => {
    models.access.mockResolvedValue({
      project: { ...project, parentProject: "parent", manager: "lead" },
      root: { owner: "owner" }, permissions: {},
    });
    models.findUsers.mockReturnValue(rows([{ _id: "lead", name: "Chi Võ" }, { _id: "owner", name: "An Trần" }]));
    expect((await ask("Ai phụ trách dự án này?", "vi")).answer).toBe("Người phụ trách dự án là Chi Võ. [1]");
    expect((await ask("Who owns this project?", "en")).answer).toBe("The parent program owner is An Trần. [1]");
    models.access.mockResolvedValue({
      project: { ...project, parentProject: "parent", manager: null },
      root: { owner: "owner" }, permissions: {},
    });
    expect((await ask("Who manages this project?", "en")).answer).toBe("This subproject has no assigned lead yet. [1]");
  });

  it("does not confuse a named task's assignee with the project leader", async () => {
    models.findTasks.mockReturnValue(rows([{
      _id: "task-id", title: "Kiểm thử Mobile", status: "doing", description: "",
      assignee: { name: "Bình Mai" }, dueAt: new Date("2026-12-10T01:00:00Z"),
    }]));
    expect((await ask('Who is responsible for "Kiểm thử Mobile"?', "en")).answer).toContain("Assignee: Bình Mai");
    const followUp = await ask("And the deadline?", "en", ['Who is assigned to "Kiểm thử Mobile"?']);
    expect(followUp.answer).toContain("10 December 2026");
    expect(followUp.sources[0]).toMatchObject({ id: "task-id", kind: "task" });
    expect(models.findUsers).not.toHaveBeenCalled();
  });

  it("only searches project events and visible post comments", async () => {
    models.findPosts.mockReturnValue(rows([{ _id: "visible-post", title: "Calendar notes", body: "" }]));
    models.visiblePosts.mockResolvedValue(["visible-post"]);
    models.findComments.mockReturnValue(rows([{ post: "visible-post", body: "Acorn" }]));
    const response = await ask("Find Acorn", "en");
    expect(response.sources[0]).toMatchObject({ id: "visible-post", kind: "post", excerpt: "Comment: Acorn" });
    expect(models.findEvents).toHaveBeenCalledWith(expect.objectContaining({ project: projectId }));
    expect(models.findPosts).toHaveBeenCalledWith({ project: projectId, $or: [{ hidden: { $ne: true } }, { author: "member" }] });
    expect(models.findComments).toHaveBeenCalledWith({ project: projectId, post: { $in: ["visible-post"] } });
  });

  it("answers a named event's location from the project calendar", async () => {
    models.findEvents.mockReturnValue(rows([{
      _id: "event", title: "Lễ ra mắt", kind: "event",
      startsAt: new Date("2026-12-10T01:00:00Z"), location: "Phòng B204",
    }]));
    const result = await ask('Where is the event "Lễ ra mắt"?', "en");
    expect(result).toMatchObject({ generation: "summary", sources: [{ kind: "event", id: "event" }] });
    expect(result.answer).toContain("Location: Phòng B204.");
  });

  it("shows an actual excerpt from a named post when a model answer is unavailable", async () => {
    vi.stubEnv("DAYMATE_LOCAL_AI", "");
    vi.stubEnv("DAYMATE_OLLAMA_MODEL", "");
    models.findPosts.mockReturnValue(rows([{
      _id: "post", title: "Quy ước gửi ảnh", body: "Xin phép trước khi dùng chân dung người đọc.",
    }]));
    const result = await ask('According to "Quy ước gửi ảnh", what should we check before using portraits?', "en");
    expect(result).toMatchObject({ generation: "summary", sources: [{ id: "post", kind: "post" }] });
    expect(result.answer).toContain("Xin phép trước khi dùng chân dung người đọc. [1]");
  });

  it("matches common English search terms against Vietnamese file names", () => {
    const file = { id: "quote", kind: "file", title: "Báo giá quý 1.pdf", excerpt: "Tệp trong dự án" } as const;
    expect(rankProjectSources([file], "Find the latest quote", { file: true })).toEqual([file]);
  });

  it("returns the newest matching document with an openable source", async () => {
    models.findFiles.mockReturnValue(rows([
      { _id: "old", name: "Báo giá quý 1.pdf", createdAt: new Date("2026-12-01") },
      { _id: "new", name: "Báo giá quý 2.pdf", createdAt: new Date("2026-12-02") },
    ]));
    const result = await ask("Find the latest quote", "en");
    expect(result).toMatchObject({ generation: "summary", sources: [{ id: "new", kind: "file" }] });
    expect(result.answer).toContain("Báo giá quý 2.pdf [1]");
  });
});
