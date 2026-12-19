import "dotenv/config";
import { createHash } from "node:crypto";
import { demoBranches, demoLogin, demoPeople, hierarchyDemo, independentDemo, type DemoPerson, type DemoSpace } from "./demo-workspace-data.ts";

const base = `http://127.0.0.1:${Number(process.env.API_PORT || 4000)}`;
const now = Date.now();
const hour = 3600_000;
const at = (hours: number) => new Date(now + hours * hour).toISOString();
const people = Object.keys(demoPeople) as DemoPerson[];

type Account = { token: string; user: { id: string; name: string; email: string } };
type Named = { _id: string; name: string };
type Titled = { _id: string; title: string };
type Group = { id: string; name: string };
type ChatSync = { items: { message: { messageId: string } }[]; nextCursor: string | null; hasMore: boolean };
type Project = Named & {
  kind: "independent" | "hierarchical";
  owner: string;
  manager?: string | null;
  parentProject?: string | null;
  archived: boolean;
  members: { _id: string }[];
  children?: Named[];
  plannedHours: number;
  actualHours: number;
  plannedBudget: number;
  spentBudget: number;
};

class ApiFailure extends Error {
  constructor(readonly status: number, path: string, detail: string) {
    super(`${path} (${status}) ${detail}`);
  }
}

async function request<T>(path: string, token = "", method = "GET", body?: object): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && !form && { "Content-Type": "application/json" }),
    },
    body: form ? body : body && JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new ApiFailure(response.status, path, (await response.text()).slice(0, 200));
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

async function demoAccount(person: DemoPerson) {
  const login = demoLogin(person);
  try {
    return await request<Account>("/auth/login", "", "POST", login);
  } catch (error) {
    if (!(error instanceof ApiFailure) || error.status !== 401) throw error;
    return request<Account>("/auth/register", "", "POST", { ...login, name: demoPeople[person] });
  }
}

const health = await request<{ mongo: boolean }>("/health");
if (!health.mongo) throw new Error("Start the DayMate development API with MongoDB connected.");

const accounts = {} as Record<DemoPerson, Account>;
const usbDemo = process.argv.includes("--usb");

async function rootProject(space: DemoSpace, kind: Project["kind"]) {
  const director = accounts.an;
  const current = await request<Project[]>("/projects", director.token);
  // Earlier demo sessions included a "Demo · " prefix on the two root projects.
  const existing = current.find((project) =>
    project.kind === kind && project.owner === director.user.id &&
    (project.name === space.name || project.name === `Demo · ${space.name}`));
  return existing ?? request<Project>("/projects", director.token, "POST", { name: space.name, description: space.description, kind });
}

async function joinProject(project: Project, names: readonly DemoPerson[]) {
  const director = accounts.an;
  if (project.parentProject) {
    const userIds = names.map((name) => accounts[name].user.id).filter((id) => !project.members.some((member) => member._id === id));
    if (userIds.length) await request(`/projects/${project._id}/members`, director.token, "POST", { userIds });
    return;
  }
  for (const name of names) {
    const recipient = accounts[name];
    if (project.members.some((member) => member._id === recipient.user.id)) continue;
    const pending = await request<{ _id: string; project: Named }[]>("/project-invitations", recipient.token);
    const invitation = pending.find((row) => row.project._id === project._id) ??
      await request<{ _id: string }>(`/projects/${project._id}/invitations`, director.token, "POST", { userId: recipient.user.id });
    await request(`/project-invitations/${invitation._id}/respond`, recipient.token, "POST", { accept: true });
  }
}

function stableUuid(key: string) {
  const hash = createHash("sha256").update(`daymate-demo/${key}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function hasMessage(token: string, id: string) {
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: "200" });
    if (cursor) query.set("cursor", cursor);
    const page: ChatSync = await request(`/chat/messages/sync?${query}`, token);
    if (page.items.some((row) => row.message.messageId === id)) return true;
    cursor = page.hasMore ? page.nextCursor : null;
  } while (cursor);
  return false;
}

async function sendConversation(projectId: string, channel: Group, config: DemoSpace["channels"][number], lead: Account) {
  const sessionId = stableUuid(channel.id);
  const path = `/projects/${projectId}/chat-groups/${channel.id}/pins`;
  const pins = await request<{ messageId: string }[]>(path, lead.token);
  for (const [sequence, [person, body]] of config.messages.entries()) {
    const sender = accounts[person];
    const messageId = stableUuid(`${channel.id}/${sequence}`);
    const attachmentIds: string[] = [];
    if (config.file && sequence === config.messages.length - 1) {
      if (await hasMessage(sender.token, messageId)) continue;
      const data = new FormData();
      data.append("groupId", channel.id);
      data.append("files", new Blob([config.file.body], { type: "text/plain" }), config.file.name);
      const uploaded = await request<{ id: string }[]>("/chat/attachments", sender.token, "POST", data);
      attachmentIds.push(...uploaded.map(({ id }) => id));
    }
    await request("/chat/messages/group", sender.token, "POST", {
      groupId: channel.id, messageId, sessionId, sequence,
      body, timestamp: now - (config.messages.length - sequence) * 3 * 60_000, attachmentIds,
    });
    if (sequence === 0 && !pins.some((row) => row.messageId === messageId))
      await request(`${path}/${messageId}/${sender.user.id}`, lead.token, "PUT");
  }
}

async function fillProject(project: Project, space: DemoSpace) {
  const director = accounts.an;
  if (project.archived) {
    console.log(`Skipped archived sample ${project.name}`);
    return;
  }
  const lead = accounts[space.lead];
  const { token } = lead;
  const path = `/projects/${project._id}`;
  const [plannedHours, actualHours, plannedBudget, spentBudget] = space.resources;
  if (![project.plannedHours, project.actualHours, project.plannedBudget, project.spentBudget].some(Boolean))
    await request(`${path}/resources`, token, "PATCH", { plannedHours, actualHours, plannedBudget, spentBudget });

  type SampleTask = Titled & { dueAt?: string };
  const planDemo = usbDemo && space === demoBranches[0];
  const currentTasks = await request<SampleTask[]>(`${path}/tasks`, token);
  const tasksByTitle = new Map(currentTasks.map((task) => [task.title, task]));
  for (const task of space.tasks) {
    if (tasksByTitle.has(task.title)) continue;
    const predecessor = task.after ? tasksByTitle.get(task.after) : undefined;
    const start = Math.max(+new Date(at(task.start)), predecessor?.dueAt ? +new Date(predecessor.dueAt) + 15 * 60_000 : -Infinity);
    const saved = await request<SampleTask>(`${path}/tasks`, token, "POST", {
      title: task.title, description: task.description, status: task.status,
      ...(planDemo && { estimatedMinutes: task.assignee === "dung" ? 300 : 90 }),
      assignee: accounts[task.assignee].user.id, startsAt: new Date(start).toISOString(), dueAt: new Date(start + (task.due - task.start) * hour).toISOString(),
      ...(predecessor && { dependencies: [{ predecessorId: predecessor._id, type: "FS", lagMinutes: 15 }] }),
    });
    tasksByTitle.set(task.title, saved);
  }
  if (planDemo) {
    await request(`${path}/workload-capacity/${accounts.dung.user.id}`, director.token, "PUT", { minutes: 240 });
    await request(`${path}/schedule-baseline`, director.token, "POST", {});
  }

  const events = await request<Titled[]>(`${path}/events`, token);
  for (const [title, start, deadline, note] of space.events) {
    if (events.some((event) => event.title === title)) continue;
    await request(`${path}/events`, token, "POST", {
      title, note, kind: deadline ? "project_deadline" : "event", startsAt: at(start), endsAt: at(start + 0.75),
      reminderOffsets: [hour],
    });
  }

  const { title, body, review, comment } = space.discussion;
  const posts = await request<Titled[]>(`${path}/discussions`, token);
  const post = posts.find((row) => row.title === title) ?? await request<Titled>(`${path}/discussions`, token, "POST", { title, body });
  const commentsPath = `${path}/discussions/${post._id}/comments`;
  const comments = await request<{ body: string }[]>(commentsPath, token);
  if (!comments.some((row) => row.body === comment))
    await request(commentsPath, accounts[review].token, "POST", { body: comment });

  const groups = await request<Group[]>(`${path}/chat-groups`, token);
  for (const config of space.channels) {
    const channel = groups.find((group) => group.name === config.name) ?? await request<Group>(`${path}/chat-groups`, token, "POST", { name: config.name });
    await sendConversation(project._id, channel, config, lead);
  }
  console.log(`Demo ready · ${project.name} (${space.tasks.length} tasks, ${space.events.length} calendar entries, ${space.channels.length} channels)`);
}

async function seedWorkspace() {
  for (const person of people) accounts[person] = await demoAccount(person);
  const director = accounts.an;
  if (usbDemo) {
    await request("/me/assistant-access", director.token, "PUT", { level: "confirm" });
    await request("/me/assistant-access", accounts.dung.token, "PUT", { level: "read" });
  }

  const independent = await rootProject(independentDemo, "independent");
  if (!independent.archived) {
    await joinProject(independent, independentDemo.members);
    if (!independent.members.some((member) => member._id === accounts.binh.user.id))
      await request(`/projects/${independent._id}/invitations`, director.token, "POST", { userId: accounts.binh.user.id });
  }
  await fillProject(independent, independentDemo);

  const root = await rootProject(hierarchyDemo, "hierarchical");
  if (!root.archived) {
    await joinProject(root, hierarchyDemo.members);
    const current = await request<Project>(`/projects/${root._id}`, director.token);
    for (const space of demoBranches) {
      const saved = current.children?.find((child) => child.name === space.name);
      const child = saved ? await request<Project>(`/projects/${saved._id}`, director.token) :
        await request<Project>(`/projects/${root._id}/children`, director.token, "POST", {
          name: space.name, description: space.description,
          managerId: accounts[space.lead].user.id, memberIds: space.members.map((name) => accounts[name].user.id),
        });
      if (!child.archived) {
        await joinProject(child, [...new Set<DemoPerson>(["an", space.lead, ...space.members])]);
        const joined = await request<Project>(`/projects/${child._id}`, director.token);
        if (!joined.manager) {
          await request(`/projects/${child._id}/manager`, director.token, "PUT", { userId: accounts[space.lead].user.id });
        }
      }
      await fillProject(child, space);
    }
  }
  await fillProject(root, hierarchyDemo);

  const directConversation = [
    ["dung", "an", "Minh Anh ơi, cậu còn ở trường không?"],
    ["an", "dung", "Có, tớ đang ở phòng in. Sao thế?"],
    ["dung", "an", "In hộ tớ thêm hai tờ chỉ đường ra cửa thư viện với. Sáng nay có mấy bạn đi nhầm sang nhà B."],
    ["an", "dung", "Khổ A3 như hôm qua à?"],
    ["dung", "an", "Ừ, đen trắng thôi cũng được. Tớ qua lấy luôn."],
    ["an", "dung", "Đợi 5 phút nhé, đang có người in cả tập đề cương 😅"],
  ] as const;
  const directSession = stableUuid(`${director.user.id}/direct/dung`);
  for (const [sequence, [from, to, body]] of directConversation.entries()) {
    await request("/chat/messages/direct", accounts[from].token, "POST", {
      receiverId: accounts[to].user.id, sessionId: directSession, messageId: stableUuid(`${directSession}/${sequence}`),
      sequence, body, timestamp: now - (directConversation.length - sequence) * 4 * 60_000,
    });
  }
}

try {
  await seedWorkspace();
} finally {
  await Promise.allSettled(Object.values(accounts).map(({ token }) => request("/auth/logout", token, "POST")));
}
console.log("Sign in as an.demo@example.test for the director or dung.demo@example.test for work across several branches.");
