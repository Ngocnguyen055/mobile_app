import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";
import "../backend/config.ts";
import { createApi } from "../backend/app.ts";
import { readGoogleCalendarConfig } from "../backend/calendar/googleClient.ts";
import { groundedAssistantFlow } from "../shared/projectAnswers.ts";
import { demoLogin, hierarchyDemo } from "./demo-workspace-data.ts";

const flags = new Set(process.argv.slice(2));
const offline = flags.has("--offline");
const legacy = flags.has("--legacy");
const providerFetch = globalThis.fetch;
const observed = [];
globalThis.fetch = async (url, options) => {
  const response = await providerFetch(url, options);
  if (String(url) !== "https://api.groq.com/openai/v1/chat/completions") return response;
  const body = await response.clone().json().catch(() => null);
  let plan;
  try { plan = JSON.parse(body?.choices?.[0]?.message?.content ?? body?.error?.failed_generation); } catch { plan = undefined; }
  const errorCode = body?.error?.code;
  const schemaError = !response.ok && /schema/iu.test(body?.error?.message ?? "") &&
    !body?.error?.failed_generation ? body.error.message.slice(0, 300) : undefined;
  observed.push({ status: response.status, model: body?.model, steps: plan?.steps,
    retryAfter: Number(response.headers.get("retry-after")), errorCode, schemaError });
  return response;
};
if (offline) {
  process.env.DAYMATE_AI_PROVIDER = "";
  process.env.DAYMATE_LOCAL_AI = "";
  process.env.DAYMATE_OLLAMA_MODEL = "";
}
await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/student_planner");
const server = createApi(readGoogleCalendarConfig()).listen(0, "127.0.0.1");
const runId = Date.now().toString(36);
let nextProviderUse = 0;
let base;
const testTokens = [];

try {
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, token, data, method) {
    const res = await providerFetch(base + path, {
      method: method ?? (data ? "POST" : "GET"),
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(data && { "Content-Type": "application/json" }) },
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} at ${path.replace(/[a-f\d]{24}/giu, "{id}")}`);
    return { data: res.status === 204 ? null : await res.json(), flow: res.headers.get("x-daymate-assistant"),
      tools: res.headers.get("x-daymate-tools")?.split(",") ?? [] };
  }
  const get = async (path, token, data, method) => (await request(path, token, data, method)).data;
  const login = async (user) => {
    const session = await get("/auth/login", null, demoLogin(user));
    testTokens.push(session.token);
    return session;
  };
  const { token: viewer } = await login("dung");
  const { token: director, user } = await login("an");
  for (const [name, token] of [["dung", viewer], ["an", director]]) {
    const { level } = await get("/me/assistant-access", token);
    if (level === "guide") {
      throw new Error(`Enable read access in Settings → Assistant access for ${name}.demo@example.test before evaluating project data.`);
    }
  }
  const [visible, directory, google, inbox, contacts] = await Promise.all([
    get("/projects", viewer), get("/projects", director), get("/integrations/google-calendar", viewer),
    get("/notifications?limit=50", viewer), get("/contacts", viewer),
  ]);
  const program = directory.find((project) => project.kind === "hierarchical" && !project.parentProject && project.name === hierarchyDemo.name);
  const children = visible.filter((project) => project.parentProject === program?._id);
  if (!program || !children.length) throw new Error("Seed the demo workspace before running this evaluation.");
  const childWithTasks = await Promise.all(children.map(async (project) => ({
    project, tasks: await get(`/projects/${project._id}/tasks`, viewer),
  })));
  const { project: child, tasks } = childWithTasks.find((entry) => entry.tasks.some((task) => task.status === "done")) ?? childWithTasks[0];
  const unread = inbox.filter((row) => !row.readAt).length;
  const completed = tasks.filter((task) => task.status === "done");
  const account = (answer, id) => answer.sources.find((source) => source.kind === "account" && source.id === id);
  const guide = (answer, id) => answer.sources.some((source) => source.kind === "help" && source.id === id);
  const observations = [];
  let currentContext = [];
  const onlyCase = process.argv.find((arg) => arg.startsWith("--case="))?.slice("--case=".length);

  async function evaluate({ id, lang, token, projectId, question, continuation, steps, params, records, claims }) {
    if (onlyCase && id !== onlyCase) return;
    if (!offline) await sleep(Math.max(0, nextProviderUse - Date.now()));
    observed.length = 0;
    const path = projectId ? `/projects/${projectId}/answers` : "/assistant/answers";
    const context = continuation ? currentContext : [];
    const { data, flow, tools } = await request(path, token, {
      question, language: lang, history: context.map((row) => row.question), context,
      ...(!legacy && { flow: groundedAssistantFlow }),
    });
    if (data.answer) currentContext = [...context, { question, answer: data.answer.slice(0, 900).trim() }].slice(-3);
    nextProviderUse = Date.now() + Math.max(16, ...observed.map((item) => item.status === 429 ? item.retryAfter || 0 : 0)) * 1000;
    const plans = observed.flatMap((row) => row.status === 200 ? row.steps ?? [] : []);
    const answer = { ...data, answer: data.answer ?? "" };
    const score = {
      intent: offline ? null : steps.every((op) => plans.some((step) => step.op === op)),
      tools: offline ? null : steps.every((op) => tools.includes(op)),
      parameters: offline ? null : Boolean(params(plans)),
      records: Boolean(records(answer)),
      claims: Boolean(claims(answer)),
    };
    observations.push({ id, lang, score, flow, provider: observed.map(({ status, model, steps: planned, errorCode, schemaError }) =>
      ({ status, model, operations: planned?.map((step) => step.op), errorCode, schemaError })) });
    console.log(JSON.stringify({ ...observations.at(-1), tools, ...(Object.values(score).includes(false) && !offline && { plan: plans }),
      ...observed.some((row) => row.status === 400 && row.steps) && { rejectedPlan: observed.flatMap((row) => row.status === 400 ? row.steps ?? [] : []) } }));
    return data;
  }

  if (flags.has("--fresh")) {
    const lead = child.members.find((member) => member._id === child.manager);
    const invitations = await get("/project-invitations", viewer);
    await evaluate({
      id: "fresh-vi-lead-and-call", lang: "vi", token: viewer,
      question: `Ở nhóm dự án "${child.name}", mình sẽ trao đổi với ai đang phụ trách? Chỉ thêm cách tham gia cuộc gọi đang diễn ra.`,
      steps: ["project", "help"], params: (plan) => plan.some((step) => step.op === "project" && step.fields.includes("leader")),
      records: (answer) => answer.sources.some((source) => source.id === child._id && source.projectTab === "members") && guide(answer, "group-call"),
      claims: (answer) => !!lead?.name && answer.answer.includes(lead.name) && /biểu tượng camera/u.test(answer.answer),
    });
    await evaluate({
      id: "fresh-en-switch-language", lang: "en", token: viewer, continuation: true,
      question: "Put the call aside. When was that project first created, and can you tell whether I can edit it?",
      steps: ["project"], params: (plan) => plan.some((step) => step.op === "project" &&
        step.fields.includes("created") && step.fields.includes("viewerAccess")),
      records: (answer) => ["overview", "members"].every((tab) => answer.sources.some((source) =>
        source.id === child._id && source.projectTab === tab)),
      claims: (answer) => /was created on/iu.test(answer.answer) && answer.answer.includes(String(new Date(child.createdAt).getFullYear())) &&
        /member|lead|owner/iu.test(answer.answer),
    });
    await evaluate({
      id: "fresh-vi-invites-and-notifications", lang: "vi", token: viewer, projectId: child._id,
      question: "Có lời mời nào của người khác đang đợi mình chấp nhận không? Với lại mình muốn kiểm tra các thông báo mới thì mở màn nào?",
      steps: ["account", "help"], params: (plan) => plan.some((step) => step.field === "invitations"),
      records: (answer) => !!account(answer, "invitations") && guide(answer, "notifications"),
      claims: (answer) => answer.answer.includes(`${invitations.length} lời mời`) && /chuông/u.test(answer.answer),
    });
    await evaluate({
      id: "fresh-en-project-progress-and-budget", lang: "en", token: viewer, projectId: child._id,
      question: "I have to report spending for this project. Give me the current budget figures and point me to the view for checking work dependencies on the schedule.",
      steps: ["project", "help"], params: (plan) => plan.some((step) => step.op === "project" && step.fields.includes("resources")),
      records: (answer) => answer.sources.some((source) => source.id === child._id && source.projectTab === "resources") &&
        (guide(answer, "dependencies") || guide(answer, "project-progress")),
      claims: (answer) => [child.plannedBudget ?? 0, child.spentBudget ?? 0].every((amount) =>
        answer.answer.includes(new Intl.NumberFormat("en-GB", { style: "currency", currency: child.currency || "VND" }).format(amount))) &&
        /Progress/u.test(answer.answer),
    });
    const backendProject = children.find((project) => project.name.includes("Backend"));
    if (!backendProject) throw new Error("The seeded Backend subproject is missing.");
    const backendLead = backendProject.members.find((member) => member._id === backendProject.manager);
    await evaluate({
      id: "fresh-en-discover-project-then-read", lang: "en", token: viewer,
      question: "I can't recall a project title. Find it in my accessible projects using just the title fragment Backend, then use that result to tell me its lead and member count.",
      steps: ["projects", "project"], params: () => {
        const [first, next] = observed.filter((item) => item.status === 200);
        return first?.steps?.some((step) => step.op === "projects" && /backend/iu.test(step.query ?? "")) &&
          next?.steps?.some((step) => step.op === "project" && step.scope === backendProject.name &&
            step.fields.includes("leader") && step.fields.includes("memberCount"));
      },
      records: (answer) => answer.sources.filter((source) => source.id === backendProject._id && source.projectTab === "members").length === 2,
      claims: (answer) => !!backendLead?.name && answer.answer.includes(backendLead.name) &&
        answer.answer.includes(`${backendProject.members.length} member`) && !/couldn't find|could not be completed/iu.test(answer.answer),
    });
  } else if (!flags.has("--holdout")) {
    await evaluate({
      id: "vi-account-two-reads", lang: "vi", token: viewer,
      question: "Quyền đọc Google Tasks của tài khoản mình hiện ra sao? Kiểm tra luôn số mục chưa đọc trong hộp thông báo DayMate.",
      steps: ["account"], params: (plan) => ["google", "notifications"].every((field) => plan.some((step) => step.field === field)),
      records: (answer) => !!account(answer, "google") && !!account(answer, "notifications"),
      claims: (answer) => {
        const googleAnswer = google.connected ? /Google Tasks/u : /chưa cấu hình|chưa kết nối|cần kết nối lại/u;
        return googleAnswer.test(answer.answer) && account(answer, "notifications")?.excerpt.includes(`${unread} mục chưa đọc`);
      },
    });
    await evaluate({
      id: "en-record-and-app-guide", lang: "en", token: viewer, projectId: child._id,
      question: "Which work items here are already finished? Then show where a teammate can save a shared attachment to the phone.",
      steps: ["records", "help"], params: (plan) => plan.some((step) => step.op === "records" && step.kind === "task" && step.status === "done"),
      records: (answer) => {
        const returned = answer.sources.filter((source) => source.kind === "task");
        return guide(answer, "documents") && returned.length === Math.min(completed.length, 6) &&
          returned.every((source) => completed.some((task) => task._id === source.id));
      },
      claims: (answer) => /download|save/iu.test(answer.answer) && answer.answer.includes(String(completed.length)),
    });
    await evaluate({
      id: "en-explicit-scope", lang: "en", token: director, projectId: child._id,
      question: `Switch the context to program "${program.name}". Who owns it and how many people belong to it?`,
      steps: ["project"], params: (plan) => plan.some((step) => step.op === "project" && step.scope !== child.name &&
        step.fields.includes("owner") && step.fields.includes("memberCount")),
      records: (answer) => answer.sources.length >= 2 && answer.sources.every((source) => source.id === program._id),
      claims: (answer) => answer.answer.includes(String(program.members.length)) && /owner/u.test(answer.answer),
    });
    await evaluate({
      id: "vi-context-after-english", lang: "vi", token: director, projectId: child._id, continuation: true,
      question: "Với dự án vừa nhắc tới, bây giờ tôi có thể sửa những phần nào?",
      steps: ["project"], params: (plan) => plan.some((step) => step.op === "project" &&
        (!step.scope || step.scope === "selected" || step.scope === program.name) && step.fields.includes("viewerAccess")),
      records: (answer) => answer.sources.some((source) => source.id === program._id && source.projectTab === "members"),
      claims: (answer) => /Chủ dự án tổng/u.test(answer.answer),
    });
    await evaluate({
      id: "vi-contacts-and-privacy", lang: "vi", token: viewer,
      question: "Danh bạ của mình có mấy người? Mình vào đâu để gửi lời nhắn riêng?",
      steps: ["account", "help"], params: (plan) => plan.some((step) => step.field === "contacts"),
      records: (answer) => !!account(answer, "contacts") && guide(answer, "direct-messages"),
      claims: (answer) => answer.answer.includes(`${contacts.length} liên hệ`) && /Tin nhắn/u.test(answer.answer),
    });
    await evaluate({
      id: "en-missing-data", lang: "en", token: viewer, projectId: child._id,
      question: "Can you confirm the identity of the person who signed off a completed task for me, including the original approval record?",
      steps: ["account"], params: (plan) => plan.some((step) => step.field === "approval_history"),
      records: (answer) => !!account(answer, "approval_history"),
      claims: (answer) => /does not store the approver/iu.test(answer.answer),
    });
  } else {
    const day = 86_400_000;
    const offset = 7 * 3_600_000;
    const start = Math.floor((Date.now() + offset) / day) * day - offset;
    const range = new URLSearchParams({ from: new Date(start).toISOString(), to: new Date(start + day).toISOString() });
    const agenda = await get(`/calendar?${range}`, viewer);
    const progress = await get(`/projects/${program._id}/progress`, director);
    const due = (await get("/my-tasks", viewer)).filter((task) =>
      task.dueAt && Date.parse(task.dueAt) >= start + day && Date.parse(task.dueAt) < start + 2 * day);
    const owner = program.members.find((member) => member._id === program.owner || member.role === "DIRECTOR");
    const ownerTasks = progress.byPerson.find((person) => person.userId === owner?._id)?.tasks ?? [];

    await evaluate({
      id: "holdout-vi-agenda-and-language", lang: "vi", token: viewer,
      question: "Tôi mượn máy để dùng DayMate. Hôm nay lịch của tôi có những cuộc hẹn nào? Chỉ thêm chỗ đổi giao diện sang tiếng Anh.",
      steps: ["agenda", "help"], params: (plan) => plan.some((step) => step.op === "agenda" && step.period === "today" && step.filter === "events"),
      records: (answer) => {
        const rows = answer.sources.filter((source) => source.kind === "event");
        return guide(answer, "language") && rows.length === Math.min(agenda.events.length, 12) &&
          rows.every((source) => agenda.events.some((event) => event._id === source.id)) &&
          !answer.sources.some((source) => source.kind === "task");
      },
      claims: (answer) => /Ngôn ngữ ứng dụng|English/u.test(answer.answer) &&
        (agenda.events.length > 0 || /không có mục/iu.test(answer.answer)),
    });
    await evaluate({
      id: "holdout-vi-projects-and-progress", lang: "vi", token: director, projectId: child._id,
      question: `Cho tôi số việc đã hoàn thành của dự án "${program.name}", kèm số lượng dự án DayMate tôi có thể mở.`,
      steps: ["project", "projects"], params: (plan) => plan.some((step) => step.op === "project" && step.fields.includes("progress")),
      records: (answer) => answer.sources.some((source) => source.id === program._id && ["children", "progress"].includes(source.projectTab)) &&
        answer.sources.filter((source) => source.kind === "project" && !source.projectTab).every((source) => directory.some((row) => row._id === source.id)),
      claims: (answer) => answer.answer.includes(`${progress.done}/${progress.total}`) && answer.answer.includes(`${directory.length} dự án`),
    });
    await evaluate({
      id: "holdout-en-global-due-and-google", lang: "en", token: viewer, projectId: child._id,
      question: "I want a view beyond this workspace. Tell me what is due for me tomorrow across all projects and whether I've granted access to Google Tasks.",
      steps: ["work", "account"], params: (plan) => plan.some((step) => step.op === "work" && step.period === "tomorrow" && (step.assignee ?? "me") === "me") &&
        plan.some((step) => step.field === "google"),
      records: (answer) => answer.sources.some((source) => source.kind === "task_list") && !!account(answer, "google") &&
        answer.sources.filter((source) => source.kind === "task").every((source) => due.some((task) => task._id === source.id)),
      claims: (answer) => /tomorrow/iu.test(answer.answer) &&
        (google.connected ? new RegExp(`Google Tasks access: ${google.tasksGranted ? "granted" : "not granted"}`, "u").test(answer.answer)
          : /unavailable|no Google Calendar connection/iu.test(answer.answer)),
    });
    await evaluate({
      id: "holdout-en-dependent-work", lang: "en", token: director, projectId: child._id,
      question: `Find who leads program "${program.name}" first. Use that person to look up the work assigned to them within the program.`,
      steps: ["project", "work"], params: (plan) => plan.some((step) => step.op === "project" && step.fields.includes("leader")) &&
        plan.some((step) => step.op === "work" && (step.assigneeRole === "project_leader" || step.assignee === owner?.name)),
      records: (answer) => answer.sources.some((source) => source.id === program._id && source.projectTab === "members") &&
        answer.sources.filter((source) => source.kind === "task").length === Math.min(ownerTasks.length, 8) &&
        answer.sources.filter((source) => source.kind === "task").every((source) => ownerTasks.some((task) => task._id === source.id)),
      claims: (answer) => !!owner?.name && answer.answer.includes(owner.name) && answer.answer.includes(`${ownerTasks.length} task`),
    });
  }

  if (flags.has("--mutate")) {
    const title = `Assistant evaluation ${runId}`;
    const path = `/projects/${program._id}/tasks`;
    const task = await get(path, director, { title, assignee: user.id ?? user._id });
    try {
      const askTitle = (when) => evaluate({
        id: when ? "en-live-updated" : "en-live-original", lang: "en", token: director, projectId: program._id,
        question: `Check the record for "${title}" and tell me what its task status is right now.`,
        steps: ["records"], params: (plan) => plan.some((step) => step.kind === "task" && step.query?.includes(runId)),
        records: (answer) => answer.sources.some((source) => source.id === task._id),
        claims: (answer) => (when ? /In progress/u : /To do/u).test(answer.answer),
      });
      await askTitle(false);
      const current = (await get(path, director)).find((row) => row._id === task._id);
      await get(`${path}/${task._id}`, director, { version: current.version, status: "doing" }, "PATCH");
      await askTitle(true);
    } finally {
      const current = (await get(path, director)).find((row) => row._id === task._id);
      if (current) await get(`${path}/${task._id}`, director, { version: current.version }, "DELETE");
      if ((await get(path, director)).some((row) => row._id === task._id)) throw new Error("The temporary evaluation task was not removed.");
    }
  }
  for (const lang of ["vi", "en"]) {
    const group = observations.filter((entry) => entry.lang === lang);
    const full = group.filter((entry) => Object.values(entry.score).every((value) => value !== false));
    const stages = Object.fromEntries(["intent", "tools", "parameters", "records", "claims"].map((stage) => [
      stage, offline && ["intent", "tools", "parameters"].includes(stage) ? null
      : group.length ? `${group.filter((entry) => entry.score[stage]).length}/${group.length}` : null,
    ]));
    console.log(JSON.stringify({ lang, total: group.length, passed: full.length, stages }));
  }
} finally {
  await Promise.allSettled(testTokens.map((token) => providerFetch(base + "/auth/logout", {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000),
  })));
  server.close();
  await mongoose.disconnect();
  globalThis.fetch = providerFetch;
}
