import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCalendarFeed } from "../backend/calendar/readFeed.ts";
import type { ProjectAccess } from "../backend/projectAccess.ts";
import { calendarProposal, conflictWindow, parseEventText } from "../backend/projects/assistantCalendar.ts";
import { directAssistantAction } from "../backend/projects/assistantActions.ts";
import { prepareAssistantTurn } from "../backend/projects/answerConversation.ts";
import { answerAgenda } from "../backend/projects/answerAgenda.ts";
import { formatInsight, insightTopic } from "../backend/projects/assistantInsights.ts";
import { assistantBudget, assistantFetch } from "../backend/projects/assistantProvider.ts";
import { answerWithGrounding } from "../backend/projects/groundedAssistant.ts";
import { projectAssistantTools } from "../backend/projects/answerTools.ts";

vi.mock("../backend/calendar/readFeed.ts", () => ({ readCalendarFeed: vi.fn() }));
const now = new Date("2026-12-14T17:30Z"); // 15 December in Vietnam
const project = { id: "a", name: "Atlas" };
const access = { project: { ...project, _id: "a" }, permissions: { manageTasks: true } } as unknown as ProjectAccess;
const draft = (text: string, scope: ProjectAccess | null = null, previous?: string) =>
  calendarProposal(text, previous, "vi", "user", scope, false, now);
const upstream = vi.fn();
beforeEach(() => {
  vi.stubEnv("DAYMATE_AI_PROVIDER", "offline");
  vi.stubGlobal("fetch", upstream.mockReset());
  vi.mocked(readCalendarFeed).mockReset().mockResolvedValue({ tasks: [], events: [] } as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("assistant commands", () => {
  it("reports actual permissions and configured model locally, even in guide mode", () => {
    vi.stubEnv("DAYMATE_AI_PROVIDER", "groq");
    vi.stubEnv("GROQ_API_KEY", "private-test-value");
    vi.stubEnv("DAYMATE_GROQ_MODEL", "test-version");
    expect(prepareAssistantTurn("What can you do?", "vi", [], "guide").casualAnswer).toContain("Level 1");
    expect(prepareAssistantTurn("Bạn có quyền gì?", "en", [], "read").casualAnswer).toContain("Mức 2");
    expect(prepareAssistantTurn("Bạn làm được gì?", "en", [], "confirm").casualAnswer).toContain("Mức 3");
    const model = prepareAssistantTurn("Bạn đang dùng model gì?", "vi", [], "guide").casualAnswer;
    expect(model).toContain("test-version (Groq)");
    expect(model).not.toContain("private-test-value");
    expect(upstream).not.toHaveBeenCalled();
  });
  it.each(["Tạo dự án Hội sách", "Can you create a project?", "Duyệt công việc API", "Please reject this task"])(
    "does not offer unsupported actions for %s", async question => {
      const response = await directAssistantAction(question, "vi", "user", access, false);
      expect(response?.answer).toContain("chưa thể");
      expect(response?.taskDraft).toBeUndefined();
      expect(upstream).not.toHaveBeenCalled();
    });
  it.each([["Tạo lịch Ôn tập ngày mai lúc 9h", "Ôn tập"], ["Create event Online review tomorrow at 9am", "Online review"],
    ["Tạo lịch   Tổng   hợp tài liệu ngày mai lúc 10h", "Tổng hợp tài liệu"]])("keeps complete event names for %s", (input, title) => {
    expect(parseEventText(input, now).title).toBe(title);
  });
  it("uses the local date, reminder and duration without an external call", async () => {
    vi.stubEnv("DAYMATE_AI_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "fake");
    const result = await draft("Tạo lịch họp nhóm lúc 14:00 ngày mai trong 45 phút nhắc trước 1 giờ");
    expect(result?.eventDraft).toMatchObject({ title: "họp nhóm", startsAt: "2026-12-16T07:00:00.000Z",
      endsAt: "2026-12-16T07:45:00.000Z", reminderOffsets: [3600000], projectId: null });
    expect(upstream).not.toHaveBeenCalled();
  });
  it("supports English and a bounded range", () => {
    expect(parseEventText("Create event Design review tomorrow from 2pm to 3pm", now))
      .toMatchObject({ title: "Design review", time: "14:00", duration: 60, day: "2026-12-16" });
  });
  it("fills in a missing hour in a follow-up", async () => {
    expect((await draft("14h", access, "Tạo lịch học ngày mai"))?.eventDraft).toMatchObject({ title: "học", projectId: "a" });
  });
  it.each(["Tạo lịch học ngày mai", "Tạo lịch học lúc 25:00 ngày mai", "Tạo lịch học lúc 14h ngày 31/02/2027",
    "Tạo lịch học ngày mai nhắc trước 1 giờ", "Tạo lịch học lúc 10h ngày mai hàng tuần", "Tạo lịch học lúc 10h ngày 13/12/2026",
    "Tạo lịch họp cho dự án Orion ngày mai lúc 10h", "Tạo lịch học ngày mai 14:00–13:00"])("clarifies %s before querying the calendar", async text => {
    vi.stubEnv("DAYMATE_AI_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "fake");
    const result = await draft(text, access);
    expect(result?.answer).toBeTruthy();
    expect(result?.eventDraft).toBeUndefined();
    expect(readCalendarFeed).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });
  it("never interprets instructions, help or deletion as creation", async () => {
    expect(await draft("Làm sao để tạo lịch?")).toBeNull();
    expect(await draft("Đừng tạo lịch họp ngày mai lúc 9h")).toBeNull();
    const response = await directAssistantAction("Xóa dự án Atlas", "vi", "user", access, false);
    expect(response?.answer).toContain("chưa thể");
    expect(response?.taskDraft).toBeUndefined();
  });
  it("links only to a project screen with a selected project", async () => {
    const open = (scope: ProjectAccess | null) => directAssistantAction("Mở thảo luận", "vi", "user", scope, false);
    expect((await open(null))?.sources).toHaveLength(0);
    expect((await open(access))?.sources[0]).toMatchObject({ projectId: "a", guideDestination: { area: "project", tab: "discussion" } });
  });
  it("skips adjacent ranges and finds a gap after consecutive conflicts", () => {
    expect(conflictWindow(10, 20, [{ start: 20, end: 24 }, { start: 5, end: 10 }, { start: 12, end: 16 },
      { start: 34, end: 40 }])).toEqual({ count: 1, free: 24 });
  });
  it("offers a separate free slot without changing the requested time or duration", async () => {
    vi.mocked(readCalendarFeed).mockResolvedValue({ tasks: [], events: [
      { startsAt: new Date("2026-12-16T02:00Z"), endsAt: new Date("2026-12-16T03:15Z") },
    ] } as never);
    const result = await draft("Tạo lịch Ôn tập ngày mai lúc 9h trong 45 phút");
    expect(result?.eventDraft?.startsAt).toBe("2026-12-16T02:00:00.000Z");
    expect(result?.answer).not.toContain("lúc lúc");
    expect(result?.eventAlternative).toEqual({ startsAt: "2026-12-16T03:15:00.000Z", endsAt: "2026-12-16T04:00:00.000Z" });
  });
});

describe("project answers from verified records", () => {
  it("never labels an out-of-range deadline as due tomorrow on the phone", async () => {
    const task = { title: "Inventory", status: "doing", project: "a", dueAt: new Date("2026-12-16T17:00Z") };
    vi.mocked(readCalendarFeed).mockResolvedValue({ events: [], tasks: [
      { ...task, _id: "one", startsAt: new Date("2026-12-16T01:00Z") },
      { ...task, _id: "two", startsAt: new Date("2026-12-15T01:00Z") },
    ] } as never);
    const summary = await answerAgenda("user", "tomorrow", "vi", false, now);
    expect(summary.answer).toContain("Bắt đầu");
    expect(summary.answer).toContain("chưa đến hạn");
    expect(summary.answer).not.toMatch(/Hạn chót|17 tháng| – /);
  });
  const row = { _id: "t", title: "Test API", priority: "normal", assignee: "u", status: "doing" as const,
    startsAt: "2026-12-15T02:00:00Z", dueAt: "2026-12-15T07:00:00Z", estimatedMinutes: 300 };
  it("distinguishes usage questions and measures excess and logged time", () => {
    expect(insightTopic("Làm sao để xem tải việc?")).toBeUndefined();
    expect(insightTopic("Ai đang quá tải?")).toBe("capacity");
    const report = formatInsight("capacity", "vi", project, [row], now, { people: [{ id: "u", name: "Dũng", capacity: 240 }] });
    expect(report.answer).toContain("Dũng · 5 giờ / 4 giờ · vượt 1 giờ");
    const time = formatInsight("time", "vi", project, [row], now, { totals: new Map([["t", 320]]) });
    expect(time.answer).toContain("5 giờ 20 phút");
  });
  it("compares the project finish against the frozen baseline", () => {
    const risk = formatInsight("risks", "vi", project, [row], now, { baseline: Date.parse(row.dueAt) - 3600000 });
    expect(risk.answer).toContain("muộn 1 giờ");
    expect(risk.sources[0]).toMatchObject({ kind: "task", id: "t" });
  });
});

describe("cloud provider boundaries", () => {
  it("hides the draft tool and refuses a provider-supplied draft with read-only access", async () => {
    const manager = { ...access, permissions: { manageTasks: true, manageProject: true } } as ProjectAccess;
    const tools = projectAssistantTools(manager, "user", "en", now, false, false);
    expect(tools.definitions.map(tool => tool.name)).not.toContain("prepare_task_draft");
    vi.stubEnv("DAYMATE_AI_PROVIDER", "groq");
    vi.stubEnv("DAYMATE_GROQ_MODEL", "openai/gpt-oss-120b");
    vi.stubEnv("GROQ_API_KEY", "fake");
    const content = JSON.stringify({ followup: false, language: "en",
      steps: [{ op: "draft_task", title: "Ignored", description: "" }] });
    upstream.mockResolvedValueOnce(Response.json({ choices: [{ finish_reason: "stop", message: { content } }] }));
    const result = await answerWithGrounding({ access: manager, userId: "user", history: [], context: [], now,
      question: "Show my project", language: "en", googleEnabled: false, allowDrafts: false });
    expect(upstream.mock.calls[0][1].body).not.toContain("draft_task");
    expect(result).toBeNull();
  });
  it("requests a DeepSeek JSON plan and reads the local help catalog", async () => {
    vi.stubEnv("DAYMATE_AI_PROVIDER", "deepseek");
    vi.stubEnv("DEEPSEEK_API_KEY", "fake");
    vi.stubEnv("DAYMATE_DEEPSEEK_MODEL", "test-model");
    const reply = (content: string) => Response.json({ model: "test-model", choices: [{ finish_reason: "stop", message: { content } }] });
    upstream.mockResolvedValueOnce(reply("")).mockResolvedValueOnce(reply(JSON.stringify({
      steps: [{ op: "help", guide: "group-call" }], language: "vi", followup: false,
    })));
    const answer = await answerWithGrounding({ access: null, userId: "user", history: [], context: [], now,
      question: "Cách gọi video trong nhóm?", language: "vi", googleEnabled: false });
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(upstream.mock.calls[0][0]).toBe("https://api.deepseek.com/chat/completions");
    expect(JSON.parse(upstream.mock.calls[0][1].body)).toMatchObject({ model: "test-model", thinking: { type: "disabled" },
      response_format: { type: "json_object" } });
    expect(answer?.answer.sources[0]?.kind).toBe("help");
  });
  it("enforces a per-account quota across requests", () => {
    vi.stubEnv("DAYMATE_AI_CALLS_PER_MINUTE", "1");
    const ask = (userId: string) => assistantBudget({ userId } as never, { once: vi.fn() } as never,
      () => { void assistantFetch("https://example.test", {}); });
    ask("one");
    expect(() => ask("one")).toThrow("limit");
    ask("two");
    expect(upstream).toHaveBeenCalledTimes(2);
  });
});
