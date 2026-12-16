import "dotenv/config";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { TokenVerifier } from "livekit-server-sdk";
import type { CrossProjectLinks, CrossProjectTask } from "../src/shared/crossProjectLinks.ts";
import type { ProjectAnswer } from "../src/shared/projectAnswers.ts";
import type { ActivityRow, CursorPage, WorkLogPage } from "../src/shared/projectTracking.ts";
import type { ProjectEffort } from "../src/shared/projectTracking.ts";
import type { DayMateSearchResults } from "../src/shared/dayMateSearch.ts";
import { ProjectActivity, TaskWorkLog } from "../src/api/projects/trackingModels.ts";
import type { SchedulePreview, ScheduleRevisionRow } from "../src/shared/taskSchedule.ts";
import { createApi } from "../src/api/index.ts";
import {
  User,
  Project,
  ProjectMember,
  ProjectInvitation,
  ChatThreadReply,
  CrossProjectLink,
  ScheduleRevision,
  Task,
  Event,
  Discussion,
  Document,
  Comment,
  Notification,
} from "../src/api/models.ts";
import { runDeadlineNotifications } from "../src/api/notifications.ts";

// Use an isolated database on the configured cluster. Never migrate or alter the app database.
const uri = process.env.MONGO_URL;
if (!uri) throw new Error("MONGO_URL is required");
const testDatabase = `daymate_verify_${Date.now()}_${randomUUID().slice(0, 8)}`;
const models = [
  ProjectActivity,
  TaskWorkLog,
  User,
  Project,
  ProjectMember,
  ProjectInvitation,
  ChatThreadReply,
  CrossProjectLink,
  ScheduleRevision,
  Task,
  Event,
  Discussion,
  Document,
  Comment,
  Notification,
];
let server: ReturnType<ReturnType<typeof createApi>["listen"]> | undefined;
let base = "";
type Account = {
  token: string;
  user: { id: string; name: string; email: string };
};
type Row = {
  _id: string;
  version: number;
  title?: string;
  manager?: string;
  members?: { _id: string; role: string }[];
  chatGroupId?: string;
  revision?: number;
};
let checks = 0;
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAILED: ${message}`);
  checks++;
  console.log(`PASS ${message}`);
}
async function request<T = Row>(
  account: Account | null,
  path: string,
  method = "GET",
  body?: unknown,
) {
  const form = body instanceof FormData;
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(account ? { Authorization: `Bearer ${account.token}` } : {}),
      ...(!form && body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = response.headers.get("content-type")?.includes("json")
    ? await response.json()
    : await response.text();
  return { status: response.status, data: payload as T };
}
async function ok<T = Row>(
  account: Account | null,
  path: string,
  method = "GET",
  body?: unknown,
) {
  const result = await request<T>(account, path, method, body);
  if (result.status >= 400)
    throw new Error(
      `${method} ${path}: ${result.status} ${JSON.stringify(result.data)}`,
    );
  return result.data;
}
async function account(name: string): Promise<Account> {
  return ok<Account>(null, "/auth/register", "POST", {
    name,
    email: `${name.toLowerCase()}@verify.test`,
    password: randomUUID(),
  });
}

async function acceptInvitation(person: Account, projectId: string) {
  const rows = await ok<Array<{ _id: string; project: { _id: string } }>>(person, "/project-invitations");
  const invite = rows.find((row) => row.project._id === projectId);
  if (!invite) throw new Error("Expected a pending project invitation");
  await ok(person, `/project-invitations/${invite._id}/respond`, "POST", { accept: true });
}

async function inviteToProject(issuer: Account, person: Account, projectId: string) {
  await ok(issuer, `/projects/${projectId}/invitations`, "POST", { userId: person.user.id });
  await acceptInvitation(person, projectId);
}

try {
  await mongoose.connect(uri, {
    dbName: testDatabase,
    serverSelectionTimeoutMS: 15000,
  });
  await Promise.all(models.map((model) => model.init()));
  server = createApi().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const [director, manager, manager2, employee, outsider] = await Promise.all(
    ["Director", "Manager", "Manager2", "Employee", "Outside"].map(account),
  );
  assert((await request(null, "/projects")).status === 401, "JWT required");
  const permissions = "/me/assistant-access";
  const changeAccess = (who: Account, level: string) => ok<{ level: string }>(who, permissions, "PUT", { level });
  const countQuestion = "How many projects I joined in this App?";
  const askApp = (who: Account, question: string) => ok<ProjectAnswer>(who, "/assistant/answers", "POST", { question, language: "en" });
  assert((await request(null, permissions)).status === 401 && (await ok<{ level: string }>(employee, permissions)).level === "guide",
    "assistant settings require authentication and default to guides only");
  assert((await request(employee, permissions, "PUT", { level: "confirm", userId: director.user.id })).status === 400 &&
    (await request(employee, permissions, "PUT", { level: "admin" })).status === 400, "clients cannot grant access for another user or invent levels");
  assert((await askApp(employee, countQuestion)).answer?.includes("level 2"), "guide mode does not reveal account counts");
  assert((await askApp(employee, "What can you do?")).answer?.includes("Level 1"), "guide mode describes its data restrictions");
  assert((await askApp(employee, "How do I make a group video call?")).sources.some(source => source.kind === "help" && source.id !== "assistant-settings"),
    "guide mode still supports instructions without external AI");
  await changeAccess(employee, "read");
  assert((await askApp(employee, "What can you access?")).answer?.includes("Level 2"), "assistant reflects the account's new level");
  assert((await askApp(employee, countQuestion)).answer?.includes("0 projects"), "a new user's count is zero, not a guess");
  assert((await askApp(employee, "Create event Review tomorrow at 10:00")).answer?.includes("level 3"),
    "read access refuses event preparation");
  assert((await ok<{ level: string }>(manager, permissions)).level === "guide", "changing one user's access leaves other accounts untouched");
  await Promise.all([director, manager, manager2, employee, outsider].map(person => changeAccess(person, "confirm")));
  assert((await askApp(employee, "What can you do?")).answer?.includes("Level 3"), "confirmation mode describes its supported actions");
  const root = await ok(director, "/projects", "POST", {
    name: "Hierarchy verification",
    kind: "hierarchical",
  });
  assert(!!root.chatGroupId, "root chat created automatically");
  const candidates = await ok<Array<{ _id: string }>>(director, `/projects/${root._id}/member-candidates?q=manager2`);
  assert(candidates.some((candidate) => candidate._id === manager2.user.id), "candidate search finds a registered user by partial name");
  const emailMatches = await ok<Array<{ _id: string }>>(director, `/projects/${root._id}/member-candidates?q=${encodeURIComponent(manager.user.email)}`);
  assert(emailMatches.some((candidate) => candidate._id === manager.user.id), "candidate search finds a registered user by email");
  const firstInvite = await ok(director, `/projects/${root._id}/invitations`, "POST", { userId: employee.user.id });
  const retry = await ok(director, `/projects/${root._id}/invitations`, "POST", { userId: employee.user.id });
  const responsePath = `/project-invitations/${firstInvite._id}/respond`;
  assert(retry._id === firstInvite._id, "repeat invitations share the pending record");
  const landing = await ok<string>(null, `/join/project/${firstInvite._id}`);
  assert(landing.includes(`studentplanner://project-invitations/${firstInvite._id}`) && !landing.includes(root._id),
    "invitation landing page opens the app without exposing project details");
  assert((await request(employee, `/projects/${root._id}`)).status === 403, "invitation alone grants no root access");
  assert((await request(outsider, responsePath, "POST", { accept: true })).status === 404, "only the named recipient can accept an invitation");
  await ok(employee, responsePath, "POST", { accept: false });
  assert((await request(employee, `/projects/${root._id}`)).status === 403, "declining preserves existing access restrictions");
  const revoked = await ok(director, `/projects/${root._id}/invitations`, "POST", { userId: employee.user.id });
  await ok(director, `/projects/${root._id}/invitations/${revoked._id}`, "DELETE");
  assert((await request(employee, `/project-invitations/${revoked._id}/respond`, "POST", { accept: true })).status === 404, "a revoked invitation cannot be accepted");
  for (const person of [manager, manager2, employee])
    await inviteToProject(director, person, root._id);
  const child = await ok(director, `/projects/${root._id}/children`, "POST", {
    name: "Department A",
    managerId: manager.user.id,
    memberIds: [employee.user.id],
  });
  const child2 = await ok(director, `/projects/${root._id}/children`, "POST", {
    name: "Department B",
    managerId: manager2.user.id,
    memberIds: [employee.user.id],
  });
  assert((await ok(manager, `/projects/${child._id}`)).manager === manager.user.id, "appointed manager can access the child immediately");
  assert((await ok(employee, `/projects/${child2._id}`))._id === child2._id, "assigned member can access child without invitation");
  const eligible = await ok<Array<{ _id: string }>>(director, `/projects/${child._id}/member-candidates`);
  assert(eligible.some(({ _id }) => _id === director.user.id), "creating a child does not add the director to it");
  assert((await request(director, `/projects/${child._id}/members`, "POST", { userIds: [outsider.user.id] })).status === 400,
    "only root members are eligible");
  assert(
    !!child.chatGroupId && child.chatGroupId !== root.chatGroupId,
    "child has its own persistent chat",
  );
  process.env.LIVEKIT_URL = "wss://daymate-verification.example.test";
  process.env.LIVEKIT_API_KEY = "verification-key";
  process.env.LIVEKIT_API_SECRET = randomUUID();
  const callTokenPath = `/chat/groups/${child.chatGroupId}/call-token`;
  assert((await request(manager2, callTokenPath, "POST")).status === 404, "another department cannot join the call");
  const call = await ok<{ url: string; token: string }>(employee, callTokenPath, "POST");
  const claims = await new TokenVerifier(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET).verify(call.token);
  assert(
    claims.sub === employee.user.id && claims.video?.room === `daymate-channel-${child.chatGroupId}` &&
      claims.video.roomJoin && !claims.video.roomAdmin && !claims.video.canPublishData,
    "call token authorizes only the member and the selected room",
  );
  assert(
    (await request(outsider, `/projects/${child._id}`)).status === 403,
    "outsider cannot access child",
  );
  assert(
    (await request(manager, `/projects/${child2._id}/progress`)).status === 403,
    "manager cannot inspect another department",
  );
  assert(
    (
      await request(manager, `/projects/${child._id}/members`, "POST", {
        userIds: [manager2.user.id],
      })
    ).status === 403,
    "manager cannot assign child members",
  );
  assert(
    (
      await request(employee, `/projects/${child._id}/invitations`, "POST", {
        userId: manager2.user.id,
      })
    ).status === 403,
    "employee cannot manage members",
  );
  assert(
    (
      await request(manager, `/projects/${child._id}/manager`, "PUT", {
        userId: manager2.user.id,
      })
    ).status === 403,
    "only director can appoint manager",
  );
  const draft = {
    title: "Assigned task",
    assignee: employee.user.id,
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    dueAt: new Date(Date.now() + 3600000).toISOString(),
  };
  assert(
    (await request(employee, `/projects/${child._id}/tasks`, "POST", draft))
      .status === 403,
    "employee cannot create task",
  );
  const permissionsPath = `/projects/${child._id}/members/${employee.user.id}/permissions`;
  assert((await request(manager, permissionsPath, "PATCH", { manageResources: true })).status === 403,
    "child lead cannot edit permission overrides");
  await ok(director, permissionsPath, "PATCH", { manageResources: true });
  const delegated = await ok<Row & { permissions: { manageResources: boolean; manageProject: boolean } }>(employee, `/projects/${child._id}`);
  assert(delegated.permissions.manageResources && !delegated.permissions.manageProject, "owner can delegate a permission without promoting the member");
  await ok(director, permissionsPath, "PATCH", { manageResources: false });
  const updatesPath = `/projects/${child._id}/tasks`;
  await ok(manager, `/projects/${child._id}`, "PATCH", { reviewRequired: true });
  const delivery = await ok(manager, updatesPath, "POST", { ...draft, title: "Design delivery", estimatedMinutes: 60,
    priority: "urgent", checklist: [{ title: "Contrast", done: false }] });
  const createdTask = await Task.findById(delivery._id);
  assert(createdTask?.priority === "urgent" && createdTask.checklist[0].title === "Contrast", "task priority and checklist survive a reload");
  const deliveryPath = `${updatesPath}/${delivery._id}`;
  const ongoing = await ok(employee, deliveryPath, "PATCH", { version: delivery.version, status: "doing" });
  assert((await request(employee, deliveryPath, "PATCH", { version: ongoing.version, status: "done" })).status === 403, "worker cannot bypass review");
  const submitted = await ok(employee, deliveryPath, "PATCH", { version: ongoing.version, status: "review", workflowNote: "https://example.test/design" });
  assert((await request(employee, deliveryPath, "PATCH", { version: submitted.version, status: "done" })).status === 403, "worker cannot approve own delivery");
  const returned = await ok(manager, deliveryPath, "PATCH", { version: submitted.version, status: "changes", workflowNote: "Update the color contrast" });
  const resumed = await ok(employee, deliveryPath, "PATCH", { version: returned.version, status: "doing" });
  const resubmitted = await ok(employee, deliveryPath, "PATCH", { version: resumed.version, status: "review", workflowNote: "Updated the color contrast" });
  const followUp = await ok(manager, updatesPath, "POST", {
    ...draft, startsAt: draft.dueAt, dueAt: new Date(Date.now() + 7200000).toISOString(),
    title: "Follow-up delivery", dependencies: [{ predecessorId: delivery._id, type: "FS" }],
  });
  const approved = await ok<Row & { status: string }>(manager, deliveryPath, "PATCH", { version: resubmitted.version, status: "done" });
  assert(approved.status === "done", "reviewer can request changes and approve the resubmission");
  const activityPath = `/projects/${child._id}/activity`;
  const ask = (who: Account, question: string) =>
    ok<ProjectAnswer>(who, `/projects/${child._id}/answers`, "POST", { question, language: "vi" });
  const count = await askApp(employee, countQuestion);
  assert(count.answer?.includes("joined 1 project.") && count.sources[0]?.id === root._id, "project counts exclude subprojects from the main total");
  await changeAccess(manager, "guide");
  assert((await ask(manager, "Ai quá tải tuần này?")).sources.every(row => row.kind === "help"),
    "guide mode also blocks scoped data tools");
  await changeAccess(manager, "read");
  assert(!(await ask(manager, "Tạo việc Kiểm thử")).taskDraft && (await ask(manager, "Ai quá tải tuần này?")).answer?.includes(employee.user.name),
    "read mode permits reports without task actions even for project managers");
  await changeAccess(manager, "confirm");
  const calendarQuestion = "Tạo lịch họp nhóm ngày mai lúc 14:00 trong 45 phút";
  const denied = await ask(employee, calendarQuestion);
  assert(!denied.eventDraft && denied.answer?.includes("quyền"), "employee cannot draft a team event without permission");
  const personal = await ask(employee, "Tạo lịch cá nhân tập bơi ngày mai lúc 15:00");
  assert(personal.eventDraft?.projectId === null, "explicit personal event stays private in the team conversation");
  const { eventDraft } = await ask(manager, calendarQuestion);
  assert(eventDraft?.projectId === child._id && !await Event.exists({ requestId: eventDraft.requestId }),
    "assistant previews a project event without creating it");
  await changeAccess(manager, "read");
  assert((await request(manager, "/events", "POST", eventDraft)).status === 403, "revoking access disables previously prepared event confirmations");
  await changeAccess(manager, "confirm");
  const [saved, retried] = await Promise.all([ok(manager, "/events", "POST", eventDraft), ok(manager, "/events", "POST", eventDraft)]);
  assert(saved._id === retried._id && await Event.countDocuments({ requestId: eventDraft.requestId }) === 1,
    "confirming the same assistant draft twice creates just one event");
  assert((await request(manager, "/events", "POST", { ...eventDraft, title: "Other" })).status === 409,
    "a reused draft ID with different contents is rejected");
  assert((await ask(manager, calendarQuestion)).answer?.includes("Trùng"), "assistant detects the confirmed event on the next read");
  const agenda = await ask(employee, "Lich cua toi ngay mai co gi");
  assert(agenda.sources.some(item => item.kind === "event" && item.id === saved._id && item.projectId === child._id),
    "member sees the manager's new event on their own calendar inside project chat");
  const privateSave = await ok(employee, "/events", "POST", personal.eventDraft);
  assert(!(await ask(manager, "Lịch của tôi ngày mai có gì?")).sources.some(item => item.id === privateSave._id),
    "project managers cannot read another member's private calendar through the assistant");
  await ok(employee, "/events/" + privateSave._id, "DELETE");
  await ok(manager, "/events/" + saved._id, "DELETE");
  const reviewer = await ask(employee, "Ai đã duyệt công việc?");
  assert(reviewer.answer?.includes(manager.user.name) && reviewer.sources[0]?.projectTab === "activity",
    "actual reviewer is read from project activity");
  assert((await ask(manager, "Ai quá tải tuần này?")).answer?.includes(employee.user.name), "assistant scopes workload to project members");
  assert((await ask(manager, "Tạo việc Kiểm thử API")).taskDraft?.title === "Kiểm thử API", "manager can prepare a task for review");
  assert(!(await ask(employee, "Tạo việc Kiểm thử API")).taskDraft, "employee cannot prepare a restricted task");
  const activity = await ok<CursorPage<ActivityRow>>(employee, `${activityPath}?kind=task_status`);
  const transitions = activity.items.filter(row => row.taskId === delivery._id);
  assert(transitions.map(row => row.toStatus).join() === "done,review,doing,changes,review,doing" &&
    transitions[0].actor?._id === manager.user.id, "activity records successful transitions with the reviewer");
  assert((await request(manager2, activityPath)).status === 403, "another branch cannot read the activity feed");
  const logs = `${deliveryPath}/work-logs`;
  const entry = { minutes: 75, note: "Reviewed layout", requestId: randomUUID() };
  await Promise.all([ok(employee, logs, "POST", entry), ok(employee, logs, "POST", entry)]);
  const time = await ok<WorkLogPage>(manager, logs);
  const effortPath = `/projects/${child._id}/effort`;
  const report = await ok<ProjectEffort>(manager, effortPath);
  assert(report.loggedMinutes === 75 && report.overCount === 1 && report.over[0]._id === delivery._id &&
    report.over[0].estimatedMinutes === 60 && report.unestimatedCount > 0, "progress compares logged time with entered estimates only");
  assert((await request(manager2, effortPath)).status === 403, "effort is isolated from other branches");
  assert((await ok<ProjectEffort>(manager2, `/projects/${root._id}/effort`)).loggedMinutes === 0,
    "a parent view omits time from inaccessible child projects");
  assert((await ok<ProjectEffort>(director, `/projects/${root._id}/effort`)).loggedMinutes === 75,
    "a director can see total hours in accessible subprojects");
  const logged = await ok<CursorPage<ActivityRow>>(employee, activityPath + "?kind=time_logged");
  assert(logged.items.length === 1 && logged.items[0].minutes === 75 && !JSON.stringify(logged).includes(entry.note),
    "a concurrent retry records one activity and omits the private log note");
  assert((await ask(manager, "Giờ thực tế so với ước tính?")).answer?.includes("1 giờ 15 phút"), "assistant counts a retried time entry only once");
  assert(time.totalMinutes === 75 && time.items.length === 1 && time.items[0].actor?._id === employee.user.id,
    "concurrent retries log the assignee's time once");
  assert((await request(employee, logs, "POST", { ...entry, minutes: 80 })).status === 409,
    "reusing a time entry ID with another duration is rejected");
  const entryPath = `${logs}/${time.items[0]._id}`;
  assert((await request(manager, entryPath, "DELETE")).status === 404, "a manager cannot remove someone else's time entry");
  await ok(employee, entryPath, "DELETE");
  await ok(employee, entryPath, "DELETE");
  assert((await ok<CursorPage<ActivityRow>>(employee, activityPath + "?kind=time_removed")).items.length === 1,
    "time entry removal records one activity even on retry");
  assert((await ok<ProjectEffort>(manager, effortPath)).overCount === 0, "deleted time disappears from progress");
  await ok(employee, logs, "POST", entry);
  assert((await ok<WorkLogPage>(manager, logs)).totalMinutes === 0, "a delayed retry cannot restore removed time");
  assert((await ask(manager, "Giờ thực tế so với ước tính?")).answer?.includes("Đã ghi 0 phút"), "assistant omits removed time");
  const inbox = await ok<Array<{ type: string; entityId?: string }>>(employee, "/notifications");
  assert(inbox.some((item) => item.type === "task_dependency_completed" && item.entityId === followUp._id),
    "assignee can open a dependent task from the completion notification");
  await ok(manager, `/projects/${child._id}`, "PATCH", { reviewRequired: false });
  const siblingTaskPath = `/projects/${child2._id}/tasks`;
  const crossSource = await ok(manager2, siblingTaskPath, "POST", { ...draft, title: "Cross branch milestone" });
  const linkPath = `${updatesPath}/${followUp._id}/cross-project-links`;
  const linkInput = { sourceProjectId: child2._id, sourceTaskId: crossSource._id };
  assert((await request(director, linkPath, "POST", linkInput)).status === 403, "cross-project tracking starts disabled");
  assert((await request(manager, `/projects/${child._id}`, "PATCH", { allowCrossProjectLinks: true })).status === 403,
    "only the portfolio owner configures cross-project links");
  await ok(director, `/projects/${root._id}`, "PATCH", { allowCrossProjectLinks: true });
  const restrictedCandidates = await ok<CrossProjectTask[]>(manager, `${linkPath}/candidates`);
  assert(!restrictedCandidates.some((row) => row._id === crossSource._id),
    "candidate picker excludes sibling projects the lead cannot read");
  await ok(director, linkPath, "POST", linkInput);
  await ok(director, linkPath, "POST", linkInput);
  const memberLinks = await ok<CrossProjectLinks>(employee, linkPath);
  const restrictedLinks = await ok<CrossProjectLinks>(manager, linkPath);
  assert(memberLinks.links.length === 1 && memberLinks.links[0].predecessor?.title === "Cross branch milestone" &&
    restrictedLinks.links[0]?.predecessor === null, "cross-project links are idempotent and redact inaccessible source details");
  const latestFollowUp = await Task.findById(followUp._id).orFail();
  await ok(employee, `${updatesPath}/${followUp._id}`, "PATCH", { version: latestFollowUp.version, status: "doing" });
  await ok(manager2, `${siblingTaskPath}/${crossSource._id}`, "PATCH", { version: crossSource.version, status: "done" });
  const linkedInbox = await ok<Array<{ type: string; entityId?: string; title: string }>>(employee, "/notifications");
  assert(linkedInbox.some((item) => item.entityId === followUp._id && item.type === "task_dependency_completed" && item.title.includes("dự án khác")),
    "cross-project completion notifies downstream assignee without forcing a task transition");
  await ok(director, `${linkPath}/${memberLinks.links[0]._id}`, "DELETE");
  assert(!(await ok<CrossProjectLinks>(employee, linkPath)).links.length, "a cross-project link can be removed");
  await ok(director, `/projects/${root._id}`, "PATCH", { allowCrossProjectLinks: false });
  let task = await ok(manager, `/projects/${child._id}/tasks`, "POST", draft);
  task = await ok(
    employee,
    `/projects/${child._id}/tasks/${task._id}`,
    "PATCH",
    { version: task.version, status: "doing" },
  );
  assert(task.version === 2, "employee updates only own task status");
  assert(
    (
      await request(
        employee,
        `/projects/${child._id}/tasks/${task._id}`,
        "PATCH",
        { version: task.version, title: "forbidden" },
      )
    ).status === 403,
    "employee cannot edit own task content",
  );
  const otherTask = await ok(manager, `/projects/${child._id}/tasks`, "POST", {
    ...draft,
    title: "Manager task",
    assignee: manager.user.id,
  });
  assert(
    (
      await request(
        employee,
        `/projects/${child._id}/tasks/${otherTask._id}`,
        "PATCH",
        { version: otherTask.version, status: "done" },
      )
    ).status === 403,
    "employee cannot change another person's task",
  );
  const updates = await Promise.all(
    ["First", "Second"].map((title) =>
      request(manager, `/projects/${child._id}/tasks/${task._id}`, "PATCH", {
        title,
        version: task.version,
      }),
    ),
  );
  assert(
    updates.filter((r) => r.status === 200).length === 1 &&
      updates.filter((r) => r.status === 409).length === 1,
    "concurrent task updates produce one conflict",
  );

  const form = new FormData();
  form.set("title", "Attached discussion");
  form.set("body", "Real multipart test");
  form.append(
    "files",
    new Blob(["attachment content"], { type: "text/plain" }),
    "Tệp bằng chứng.txt",
  );
  const post = await ok<Row & { attachments: { _id: string; name: string }[] }>(
    employee,
    `/projects/${child._id}/discussions`,
    "POST",
    form,
  );
  assert(post.attachments.length === 1 && post.attachments[0].name === "Tệp bằng chứng.txt", "multipart attachment preserves the original Vietnamese filename");
  const find = (person: Account, q: string, page = 0) => ok<DayMateSearchResults<{ _id: string; title: string }>>(
    person, "/search?q=" + encodeURIComponent(q) + "&page=" + page);
  const postPath = `/projects/${child._id}/discussions/${post._id}`;
  const fileInfo = `/projects/${child._id}/documents/${post.attachments[0]._id}?metadata=1`;
  assert((await find(manager, "attached disc")).posts[0]?._id === post._id &&
    (await find(manager, "tep bang chung")).files[0]?._id === post.attachments[0]._id, "search finds published topics and Vietnamese filenames");
  assert(!(await find(outsider, "attached disc")).posts.length && !(await find(outsider, "tep bang chung")).files.length,
    "search isolates posts and files by membership");
  assert((await ok(manager, postPath)).title === "Attached discussion" && (await ok(manager, fileInfo))._id === post.attachments[0]._id,
    "search opens exact topics and reads file metadata without downloading a blob");
  assert(
    (
      await request(
        manager,
        `/projects/${child._id}/discussions/${post._id}`,
        "PATCH",
        { title: "not the author" },
      )
    ).status === 403,
    "moderator cannot rewrite someone else's post",
  );
  const comment = await ok(
    manager,
    `/projects/${child._id}/discussions/${post._id}/comments`,
    "POST",
    { body: "A comment" },
  );
  await ok(
    manager,
    `/projects/${child._id}/discussions/${post._id}/comments/${comment._id}`,
    "PATCH",
    { body: "Edited comment", revision: comment.revision },
  );
  await ok(
    manager,
    `/projects/${child._id}/discussions/${post._id}/visibility`,
    "PATCH",
    { hidden: true },
  );
  const chatText = "Confidential pre-membership meeting notes";
  await ok(manager, "/chat/messages/group", "POST", {
    messageId: randomUUID(), groupId: child.chatGroupId, sessionId: randomUUID(), timestamp: Date.now(), sequence: 0, body: chatText,
  });
  // A current ordinary member must not access hidden post files; director/author can.
  await ok(director, `/projects/${child._id}/members`, "POST", { userIds: [manager2.user.id] });
  assert(
    (
      await request(
        manager2,
        `/projects/${child._id}/documents/${post.attachments[0]._id}`,
      )
    ).status === 404,
    "hidden attachment denied to non-author non-moderator",
  );
  const qaPath = `/projects/${child._id}/answers`;
  assert(!(await find(manager2, "attached disc")).posts.length && !(await find(manager2, "tep bang chung")).files.length,
    "hidden posts and their attachments disappear from search");
  assert((await request(manager2, postPath)).status === 404 && (await request(manager2, fileInfo)).status === 404,
    "opening a stale search result rechecks visibility");
  assert((await request(outsider, qaPath, "POST", { question: "Attached discussion" })).status === 403,
    "project Q&A denies users outside the project");
  const hiddenAnswer = await ok<ProjectAnswer>(manager2, qaPath, "POST", { question: "Tìm file bằng chứng" });
  assert(hiddenAnswer.sources.every((source) => source.id !== post.attachments[0]._id && source.id !== post._id),
    "project Q&A excludes hidden posts and their documents");
  const visibleAnswer = await ok<ProjectAnswer>(manager, qaPath, "POST", { question: "Tìm file bằng chứng" });
  assert(visibleAnswer.sources.some((source) => source.id === post.attachments[0]._id),
    "project Q&A returns matching documents within moderator visibility");
  const newMemberAnswer = await ok<ProjectAnswer>(manager2, qaPath, "POST", { question: "pre-membership meeting" });
  const existingMemberAnswer = await ok<ProjectAnswer>(employee, qaPath, "POST", { question: "pre-membership meeting" });
  assert(!newMemberAnswer.sources.some((source) => source.excerpt === chatText) &&
    existingMemberAnswer.sources.some((source) => source.excerpt === chatText),
    "project Q&A matches the message visibility of chat sync");
  await ok(
    manager,
    `/projects/${child._id}/discussions/${post._id}/visibility`,
    "PATCH",
    { hidden: false },
  );
  assert(
    (
      await request(
        manager2,
        `/projects/${child._id}/documents/${post.attachments[0]._id}`,
      )
    ).status === 200,
    "visible attachment downloadable by child member",
  );
  const revisions = await Promise.all(
    ["Comment A", "Comment B"].map((body) =>
      request(
        manager,
        `/projects/${child._id}/discussions/${post._id}/comments/${comment._id}`,
        "PATCH",
        { body, revision: (comment.revision || 1) + 1 },
      ),
    ),
  );
  assert(
    revisions.filter((r) => r.status === 200).length === 1 &&
      revisions.filter((r) => r.status === 409).length === 1,
    "concurrent comment updates produce one conflict",
  );
  const noticeRows = await Notification.find().lean();
  assert(
    noticeRows.every((n) => !n.actor || String(n.user) !== String(n.actor)),
    "no notification sent to action actor",
  );
  assert(
    !noticeRows.some((n) => String(n.user) === outsider.user.id),
    "outsider receives no project notifications",
  );
  assert(
    !noticeRows.some(
      (n) =>
        n.type === "discussion_created" && String(n.user) === manager2.user.id,
    ),
    "child post does not notify unrelated root member",
  );
  await runDeadlineNotifications();
  await runDeadlineNotifications();
  assert(
    (await Notification.countDocuments({
      type: "task_deadline",
      entityId: task._id,
    })) === 1,
    "deadline inbox de-duplicates repeat scans",
  );

  const childAtRemoval = await ok(director, `/projects/${child._id}`);
  assert(
    (
      await request(
        director,
        `/projects/${root._id}/members/${manager.user.id}`,
        "DELETE",
        {},
      )
    ).status === 409,
    "manager removal requires replacement before mutation",
  );
  assert(
    (await ok(director, `/projects/${child._id}`)).manager ===
      childAtRemoval.manager,
    "failed manager removal rolls back data",
  );
  await ok(
    director,
    `/projects/${root._id}/members/${manager.user.id}`,
    "DELETE",
    {
      replacementManagers: [{ projectId: child._id, userId: manager2.user.id }],
    },
  );
  assert(
    (await request(manager, `/projects/${child._id}/tasks`)).status === 403,
    "root removal revokes child data access",
  );
  assert(
    (await Task.findById(otherTask._id))?.assignee == null,
    "removed member task becomes unassigned",
  );
  const changed = await ok(director, `/projects/${child._id}`);
  assert(
    changed.manager === manager2.user.id &&
      !changed.members?.some((m) => m._id === manager.user.id),
    "manager replacement and membership committed together",
  );
  await ok(director, `/projects/${root._id}/archive`, "PATCH", {
    archived: true,
  });
  assert(
    (
      (await ok(director, `/projects/${child._id}`)) as Row & {
        archived: boolean;
      }
    ).archived,
    "root archive cascades to children",
  );
  assert(
    (
      await request(employee, `/projects/${child._id}/discussions`, "POST", {
        title: "Blocked",
        body: "Archived",
      })
    ).status === 423,
    "archived project blocks new posts",
  );
  assert(
    (await request(manager2, `/projects/${child._id}/tasks`, "POST", draft))
      .status === 423,
    "archived project blocks new tasks",
  );
  assert(
    (await request(employee, `/projects/${child._id}/tasks`)).status === 200,
    "archived project remains readable",
  );
  await ok(director, `/projects/${root._id}/archive`, "PATCH", {
    archived: false,
    restoreChildren: false,
  });
  assert(
    (
      (await ok(director, `/projects/${child._id}`)) as Row & {
        archived: boolean;
      }
    ).archived,
    "restore root can leave children archived",
  );
  await ok(director, `/projects/${root._id}/archive`, "PATCH", {
    archived: false,
    restoreChildren: true,
  });
  assert(
    !(
      (await ok(director, `/projects/${child._id}`)) as Row & {
        archived: boolean;
      }
    ).archived,
    "restore root can restore children explicitly",
  );
  const independent = await ok(director, "/projects", "POST", {
    name: "Independent compatibility",
    kind: "independent",
  });
  await inviteToProject(director, employee, independent._id);
  assert(
    (
      await request(employee, `/projects/${independent._id}/tasks`, "POST", {
        ...draft,
        assignee: employee.user.id,
      })
    ).status === 403,
    "independent project permits task creation by the owner only",
  );
  const scheduleTasks = `/projects/${independent._id}/tasks`;
  const scheduleAt = (hour: number) => new Date(Date.UTC(2028, 0, 3, hour)).toISOString();
  const first = await ok(director, scheduleTasks, "POST", { title: "Design", startsAt: scheduleAt(8), dueAt: scheduleAt(10) });
  const second = await ok(director, scheduleTasks, "POST", {
    title: "Build", startsAt: scheduleAt(10), dueAt: scheduleAt(12), assignee: employee.user.id,
    dependencies: [{ predecessorId: first._id, type: "FS" }],
  });
  const third = await ok(director, scheduleTasks, "POST", {
    title: "Review", startsAt: scheduleAt(11), dueAt: scheduleAt(12),
    dependencies: [{ predecessorId: second._id, type: "FF" }],
  });
  const firstPath = `${scheduleTasks}/${first._id}`;
  const baselinePath = `/projects/${independent._id}/schedule-baseline`;
  assert((await request(employee, baselinePath, "POST", {})).status === 403, "an ordinary member cannot capture the baseline");
  const baseline = await ok<{ capturedAt: string }>(director, baselinePath, "POST", {});
  const capacityPath = `/projects/${independent._id}/workload-capacity/${employee.user.id}`;
  assert((await request(employee, capacityPath, "PUT", { minutes: 120 })).status === 403, "weekly capacity changes require permission");
  for (const minutes of [120, 240, 240]) await ok(director, capacityPath, "PUT", { minutes });
  const capacityLog = await ok<CursorPage<ActivityRow>>(employee, `/projects/${independent._id}/activity?kind=capacity_changed`);
  assert(capacityLog.items.length === 2 && capacityLog.items[0].previousCapacity === 120 && capacityLog.items[0].capacity === 240,
    "capacity activity shows old and new values and skips unchanged edits");
  const previewPath = `${firstPath}/schedule-preview`;
  const change = { version: first.version, dueAt: scheduleAt(11) };
  assert((await request(employee, previewPath, "POST", change)).status === 403, "only project management can preview rescheduling");
  const preview = await ok<SchedulePreview>(director, previewPath, "POST", change);
  assert(!!preview.token && preview.moves.map((move) => move.taskId).join() === [second._id, third._id].join() && preview.finishAfter === scheduleAt(13), "schedule preview follows multiple link types across successive tasks");
  assert((await Task.findById(first._id))?.dueAt?.toISOString() === scheduleAt(10) && (await Task.findById(third._id))?.dueAt?.toISOString() === scheduleAt(12), "preview issues no task writes");
  await ok(director, `${scheduleTasks}/${second._id}`, "PATCH", { version: second.version, description: "Concurrent edit" });
  assert((await request(director, firstPath, "PATCH", { ...change, scheduleToken: preview.token })).status === 409, "rescheduling rejects a stale dependent version");
  assert((await Task.findById(first._id))?.version === first.version, "a rejected plan leaves the edited task unchanged");
  const latest = await ok<SchedulePreview>(director, previewPath, "POST", change);
  const scheduled = await ok(director, firstPath, "PATCH", { ...change, scheduleToken: latest.token });
  const frozen = await ok<{ capturedAt: string; tasks: { taskId: string; dueAt: string }[] }>(director, baselinePath, "POST", {});
  assert(frozen.capturedAt === baseline.capturedAt && frozen.tasks.find(t => t.taskId === first._id)?.dueAt === scheduleAt(10),
    "rescheduling and recapturing keep the original baseline");
  assert(
    (await Task.findById(first._id))?.dueAt?.toISOString() === scheduleAt(11) &&
    (await Task.findById(second._id))?.startsAt?.toISOString() === scheduleAt(11) &&
    (await Task.findById(third._id))?.dueAt?.toISOString() === scheduleAt(13),
    "confirmed scheduling saves all new dates as one change",
  );
  assert(await Notification.exists({ user: employee.user.id, type: "task_rescheduled", entityId: second._id }), "the rescheduled assignee gets an inbox notification");

  const otherWork = await ok(director, "/projects", "POST", { name: "Shared work calendar", kind: "independent" });
  await inviteToProject(director, employee, otherWork._id);
  const sharedOverlap = await ok(director, `/projects/${otherWork._id}/tasks`, "POST", {
    title: "Shared review", startsAt: scheduleAt(14), dueAt: scheduleAt(15), assignee: employee.user.id,
  });
  const privateWork = await ok(manager, "/projects", "POST", { name: "Off-scope work calendar", kind: "independent" });
  await inviteToProject(manager, employee, privateWork._id);
  const privateOverlap = await ok(manager, `/projects/${privateWork._id}/tasks`, "POST", {
    title: "Off-scope review", startsAt: scheduleAt(14), dueAt: scheduleAt(15), assignee: employee.user.id,
  });
  const manualWindow = { taskId: second._id, startsAt: scheduleAt(13), dueAt: scheduleAt(16) };
  const manualChange = { version: scheduled.version, dueAt: scheduleAt(12), overrides: [manualWindow] };
  const invalidManual = await ok<SchedulePreview>(director, previewPath, "POST", { ...manualChange, overrides: [{ ...manualWindow, startsAt: scheduleAt(11) }] });
  assert(!invalidManual.token && invalidManual.issues.some((issue) => issue.taskId === second._id && issue.earliestAt === scheduleAt(12)), "manual dates violating FS show the earliest valid start and cannot be applied");
  const outside = await ok<SchedulePreview>(director, previewPath, "POST", { ...manualChange, overrides: [{ ...manualWindow, taskId: privateOverlap._id }] });
  assert(!outside.token && outside.moves.every((move) => move.taskId !== privateOverlap._id), "manual overrides are scoped to the downstream chain");
  const manualPreview = await ok<SchedulePreview>(director, previewPath, "POST", manualChange);
  assert(!!manualPreview.token && manualPreview.moves.find((move) => move.taskId === second._id)?.mode === "manual" && manualPreview.finishAfter === scheduleAt(16), "manual window changes duration and still recalculates later dependencies");
  assert(manualPreview.conflicts.length === 1 && manualPreview.conflicts[0].otherTaskId === sharedOverlap._id && manualPreview.conflicts[0].startsAt === scheduleAt(14), "overlap preview includes only projects visible to the manager");
  assert((await request(director, firstPath, "PATCH", { ...manualChange, scheduleToken: manualPreview.token })).status === 409, "overlap requires explicit confirmation on the server");
  assert((await Task.findById(first._id))?.version === scheduled.version, "the unconfirmed overlap leaves the saved plan unchanged");
  const manualSaved = await ok(director, firstPath, "PATCH", { ...manualChange, scheduleToken: manualPreview.token, acceptScheduleConflicts: true });
  const historyPath = `/projects/${independent._id}/schedule-history`;
  const history = await ok<{ items: ScheduleRevisionRow[] }>(employee, historyPath);
  assert(history.items.length === 2 && history.items[0].actor?.name === director.user.name && history.items[0].conflictCount === 1 && history.items[0].changes.some((row) => row.taskId === second._id && row.mode === "manual" && row.after.dueAt === scheduleAt(16)), "confirmed manual changes are recorded in project history with the actor and before/after dates");
  assert((await request(outsider, historyPath)).status === 403, "history is private to users with project access");

  await ok(director, firstPath, "PATCH", { version: manualSaved.version, status: "done" });
  const savedSecond = await Task.findById(second._id);
  await ok(employee, `${scheduleTasks}/${second._id}`, "PATCH", { version: savedSecond?.version, status: "doing" });
  const started = await ok<SchedulePreview>(director, previewPath, "POST", { version: manualSaved.version + 1, dueAt: scheduleAt(14) });
  assert(!started.token && started.issues.some((issue) => issue.taskId === second._id), "preview protects work already in progress");
  const thirdPath = `${scheduleTasks}/${third._id}`;
  const relink = { version: (await Task.findById(third._id))?.version, dependencies: [{ predecessorId: first._id, type: "FS", lagMinutes: 30 }] };
  const linkPreview = await ok<SchedulePreview>(director, `${thirdPath}/schedule-preview`, "POST", relink);
  await ok(director, thirdPath, "PATCH", { ...relink, scheduleToken: linkPreview.token });
  const relinkHistory = (await ok<{ items: ScheduleRevisionRow[] }>(director, historyPath)).items[0];
  assert(relinkHistory.linksAdded.some((link) => link.type === "FS" && link.lagMinutes === 30) && relinkHistory.linksRemoved.some((link) => link.type === "FF"), "history records changed links even when dates do not move");

  const vacant = await ok(director, `/projects/${root._id}/children`, "POST", { name: "Unassigned branch" });
  assert(!vacant.manager, "a child project can be created without an appointed manager");
  const selfManaged = await ok(director, `/projects/${vacant._id}/manager`, "PUT", { userId: director.user.id });
  assert(selfManaged.manager === director.user.id && selfManaged.members?.some((member) => member._id === director.user.id && member.role === "DIRECTOR"), "self-appointment preserves the director role");
  await ok(director, `/projects/${vacant._id}/members`, "POST", { userIds: [employee.user.id] });
  const changedLead = await ok(director, `/projects/${vacant._id}/manager`, "PUT", { userId: employee.user.id });
  assert(changedLead.manager === employee.user.id && changedLead.members?.some((member) => member._id === director.user.id && member.role === "DIRECTOR"), "the director can hand off the branch without losing the director role");
  assert((await request(employee, `/projects/${vacant._id}`, "DELETE")).status === 404, "the child manager cannot delete a director-owned project");
  await ok(director, `/projects/${vacant._id}`, "DELETE");
  assert((await request(employee, `/projects/${vacant._id}/tasks`)).status === 404, "trashed child cannot be opened by a member");
  assert((await ok<Row[]>(director, "/projects/trash")).some(({ _id }) => _id === vacant._id), "the director can see the project in Trash");
  assert(!(await ok<Row[]>(employee, "/projects/trash")).length, "only the owner sees a trashed project");
  await ok(director, `/projects/${root._id}`, "DELETE");
  assert((await request(employee, `/projects/${child._id}`)).status === 404, "trashing the root also hides its child projects");
  assert((await request(director, `/projects/${vacant._id}/restore-deleted`, "PATCH")).status === 409, "restore the root before its previously deleted child");
  await ok(director, `/projects/${root._id}/restore-deleted`, "PATCH");
  assert((await request(employee, `/projects/${child._id}`)).status === 200, "restoring root recovers child access");
  assert((await request(employee, `/projects/${vacant._id}`)).status === 404, "a previously deleted child remains in Trash");
  await ok(director, `/projects/${vacant._id}/restore-deleted`, "PATCH");
  assert((await request(employee, `/projects/${vacant._id}`)).status === 200, "restoring the child recovers its membership");

  await ok(director, `/projects/${child._id}/members`, "POST", { userIds: [director.user.id] });
  const payload = { messageId: randomUUID(), groupId: child.chatGroupId, sessionId: randomUUID(), timestamp: Date.now(), sequence: 0, body: "Attachment recall verification" };
  const recallAttachment = new FormData();
  recallAttachment.append("groupId", child.chatGroupId);
  recallAttachment.append("files", new Blob(["Recall verification"], { type: "text/plain" }), "recall-verification.txt");
  const [file] = await ok<{ id: string }[]>(director, "/chat/attachments", "POST", recallAttachment);
  const message = { ...payload, attachmentIds: [file.id] };
  await ok(director, "/chat/messages/group", "POST", message);
  const pinsPath = `/projects/${child._id}/chat-groups/${child.chatGroupId}/pins`;
  await ok(director, `${pinsPath}/${payload.messageId}/${director.user.id}`, "PUT");
  const thread = `/projects/${child._id}/chat-groups/${child.chatGroupId}/threads/${payload.messageId}/${director.user.id}`;
  const replyData = { body: "Verification thread reply", clientId: randomUUID() };
  const firstReply = await ok<{ id: string }>(employee, thread, "POST", replyData);
  const retriedReply = await ok<{ id: string }>(employee, thread, "POST", replyData);
  assert(firstReply.id === retriedReply.id && (await ok<unknown[]>(director, thread)).length === 1, "retries are idempotent and a channel member can read replies");
  assert((await request(outsider, thread)).status === 403, "thread replies preserve project membership boundaries");
  const messagePath = `/chat/messages/${payload.messageId}`;
  assert((await request(employee, messagePath, "DELETE")).status === 404, "a recipient cannot recall the sender's message");
  await ok(director, messagePath, "DELETE");
  await ok(director, messagePath, "DELETE");
  await ok(director, "/chat/messages/group", "POST", message);
  const chat = await ok<{ items: { message: { messageId: string; body: string; attachments: unknown[]; recalledAt?: string } }[] }>(employee, "/chat/messages/sync");
  const tombstone = chat.items.find(({ message }) => message.messageId === payload.messageId)?.message;
  assert(!!tombstone?.recalledAt && !tombstone.body && !tombstone.attachments.length, "recall sync removes contents for the recipient and repeated send does not restore them");
  assert(!(await ok<unknown[]>(employee, pinsPath)).length, "recall removes the pin from the whole channel");
  assert((await request(employee, thread)).status === 404, "recalling a message makes its replies unavailable");
  assert((await request(employee, `/chat/attachments/${file.id}`)).status === 404, "recalled attachment cannot be fetched again");
  const accessPath = `/projects/${otherWork._id}/access`;
  const patchAccess = async (members: Array<{ userId: string; [key: string]: string | boolean }>) => {
    const scope = await ok(director, `/projects/${otherWork._id}`);
    await ok(director, accessPath, "PATCH", { version: scope.version, members });
  };
  const memberRoute = `/projects/${otherWork._id}/members/${employee.user.id}`;
  const alternativeInvite = `/projects/${otherWork._id}/invitations`;
  const inviteInput = { userId: outsider.user.id };
  assert((await request(employee, alternativeInvite, "POST", inviteInput)).status === 403, "ordinary member cannot invite by default");
  await patchAccess([{ userId: employee.user.id, inviteMembers: true, leaveProject: false, deleteEvents: false, manageChannels: true }]);
  const forbiddenLeave = await ok(employee, `/projects/${otherWork._id}`);
  assert((await request(employee, memberRoute, "DELETE", { version: forbiddenLeave.version })).status === 403, "owner can disable leaving for one member");
  await inviteToProject(employee, outsider, otherWork._id);
  assert((await request(employee, `/projects/${otherWork._id}/members/${outsider.user.id}`, "DELETE", {})).status === 403,
    "granting invitations does not grant power to remove another member");
  const teamEvent = await ok(employee, `/projects/${otherWork._id}/events`, "POST", {
    title: "Permission verification event", startsAt: scheduleAt(17), endsAt: scheduleAt(18),
  });
  assert((await request(employee, `/projects/${otherWork._id}/events/${teamEvent._id}`, "DELETE")).status === 403,
    "event deletion can be disabled while event creation remains enabled");
  const channel = await ok<{ id: string }>(employee, `/projects/${otherWork._id}/chat-groups`, "POST", { name: "Delegated channel" });
  assert(!!channel.id && (await request(employee, `/projects/${otherWork._id}`, "PATCH", { name: "Denied rename" })).status === 403,
    "granting channel management does not grant editing the project");
  await patchAccess([{ userId: employee.user.id, leaveProject: true }]);
  const memberVersion = await ok(employee, `/projects/${otherWork._id}`);
  await ok(employee, memberRoute, "DELETE", { version: memberVersion.version });
  assert((await request(employee, `/projects/${otherWork._id}`)).status === 403 &&
    !(await Task.findById(sharedOverlap._id))?.assignee, "leaving revokes membership and clears task assignment");

  const leadAccess = `/projects/${vacant._id}/access`;
  await Event.insertMany(Array.from({ length: 13 }, (_, i) => ({
    title: "Tìm trang " + i, startsAt: scheduleAt(9), endsAt: scheduleAt(10), createdBy: director.user.id,
  })));
  const pageOne = await find(director, "tim trang");
  const pageTwo = await find(director, "tim trang", 1);
  assert(pageOne.more && !pageTwo.more && pageOne.events.length === 12 && pageTwo.events.length === 1 &&
    new Set([...pageOne.events, ...pageTwo.events].map(row => row._id)).size === 13,
    "a second search page returns the remaining result exactly once, even on tied timestamps");
  assert(!(await find(employee, "tim trang")).events.length, "another account cannot search the personal events");
  assert((await request(employee, "/search?q=abc&page=-1")).status === 400, "negative search page is rejected");
  const beforeLead = await ok(director, `/projects/${vacant._id}`);
  await ok(director, leadAccess, "PATCH", { version: beforeLead.version, leadId: null,
    members: [{ userId: employee.user.id, moderate: false, pinMessages: true }] });
  const editedLead = await ok<Row & { permissions: { moderate: boolean; pinMessages: boolean } }>(employee, `/projects/${vacant._id}`);
  assert(!editedLead.manager && !editedLead.permissions.moderate && editedLead.permissions.pinMessages,
    "role and permissions save together and pinning stays separate from moderation");
  if (process.env.DAYMATE_TEST_AI === "1") {
    await ok(director, `/projects/${vacant._id}/tasks`, "POST", { title: "Thiết kế banner do Lan phụ trách", assignee: employee.user.id });
    const inferred = await ok<ProjectAnswer>(director, `/projects/${vacant._id}/answers`, "POST",
      { question: "Theo tiêu đề, ai phụ trách thiết kế banner?", language: "vi" });
    assert(inferred.generation === "answered" && Boolean(inferred.answer?.includes("Lan")) && inferred.sources.length > 0,
      "the local AI answers a project question with evidence");
  }
  console.log(
    `Hierarchy API verification passed: ${checks} checks. Data used an isolated temporary database.`,
  );
} finally {
  if (server?.listening)
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  try {
    if (
      mongoose.connection.db?.databaseName === testDatabase &&
      testDatabase.startsWith("daymate_verify_")
    ) {
      await mongoose.connection.dropDatabase();
      console.log("Temporary verification database removed.");
    }
  } finally {
    await mongoose.disconnect();
  }
}
