import "dotenv/config";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { TokenVerifier } from "livekit-server-sdk";
import type { SchedulePreview, ScheduleRevisionRow } from "../src/shared/taskSchedule.ts";
import { createApi } from "../src/api/index.ts";
import {
  User,
  Project,
  ProjectMember,
  ProjectInvitation,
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
const testDatabase = `student_planner_verify_${Date.now()}_${randomUUID().slice(0, 8)}`;
const models = [
  User,
  Project,
  ProjectMember,
  ProjectInvitation,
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
  assert((await request(manager, `/projects/${child._id}`)).status === 403, "pending manager cannot access child");
  await acceptInvitation(manager, child._id);
  await acceptInvitation(employee, child._id);
  await acceptInvitation(manager2, child2._id);
  await acceptInvitation(employee, child2._id);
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
      await request(manager, `/projects/${child._id}/invitations`, "POST", {
        userId: outsider.user.id,
      })
    ).status === 400,
    "manager cannot add user outside root",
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
    "evidence.txt",
  );
  const post = await ok<Row & { attachments: Row[] }>(
    employee,
    `/projects/${child._id}/discussions`,
    "POST",
    form,
  );
  assert(post.attachments.length === 1, "post stores attachment atomically");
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
  // A current ordinary member must not access hidden post files; director/author can.
  await inviteToProject(director, manager2, child._id);
  assert(
    (
      await request(
        manager2,
        `/projects/${child._id}/documents/${post.attachments[0]._id}`,
      )
    ).status === 404,
    "hidden attachment denied to non-author non-moderator",
  );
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
  await inviteToProject(director, employee, vacant._id);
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

  const payload = { messageId: randomUUID(), groupId: child.chatGroupId, sessionId: randomUUID(), timestamp: Date.now(), sequence: 0, body: "Attachment recall verification" };
  const recallAttachment = new FormData();
  recallAttachment.append("groupId", child.chatGroupId);
  recallAttachment.append("files", new Blob(["Recall verification"], { type: "text/plain" }), "recall-verification.txt");
  const [file] = await ok<{ id: string }[]>(director, "/chat/attachments", "POST", recallAttachment);
  const message = { ...payload, attachmentIds: [file.id] };
  await ok(director, "/chat/messages/group", "POST", message);
  const pinsPath = `/projects/${child._id}/chat-groups/${child.chatGroupId}/pins`;
  await ok(director, `${pinsPath}/${payload.messageId}/${director.user.id}`, "PUT");
  const messagePath = `/chat/messages/${payload.messageId}`;
  assert((await request(employee, messagePath, "DELETE")).status === 404, "a recipient cannot recall the sender's message");
  await ok(director, messagePath, "DELETE");
  await ok(director, messagePath, "DELETE");
  await ok(director, "/chat/messages/group", "POST", message);
  const chat = await ok<{ items: { message: { messageId: string; body: string; attachments: unknown[]; recalledAt?: string } }[] }>(employee, "/chat/messages/sync");
  const tombstone = chat.items.find(({ message }) => message.messageId === payload.messageId)?.message;
  assert(!!tombstone?.recalledAt && !tombstone.body && !tombstone.attachments.length, "recall sync removes contents for the recipient and repeated send does not restore them");
  assert(!(await ok<unknown[]>(employee, pinsPath)).length, "recall removes the pin from the whole channel");
  assert((await request(employee, `/chat/attachments/${file.id}`)).status === 404, "recalled attachment cannot be fetched again");
  console.log(
    `Hierarchy API verification passed: ${checks} checks. Data used an isolated temporary database.`,
  );
} finally {
  if (server?.listening)
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  try {
    if (
      mongoose.connection.db?.databaseName === testDatabase &&
      testDatabase.startsWith("student_planner_verify_")
    ) {
      await mongoose.connection.dropDatabase();
      console.log("Temporary verification database removed.");
    }
  } finally {
    await mongoose.disconnect();
  }
}
