import { Types } from "mongoose";
import { Project, ProjectMember, Task, User } from "../models.ts";
import { accessibleProjectIds, idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import { projectRoleLabels, type ProjectRole } from "../../shared/memberPermissions.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { workloadWeekMs, workloadWeekStart } from "../../shared/projectWorkload.ts";
import type { TaskWorkflowStatus } from "../../shared/taskDependencyProgress.ts";
import { answerDate, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { followUpPattern, normalizedWords } from "./answerIntent.ts";
import { vietnamDayStart } from "./answerAgenda.ts";

export const workStates = ["any", "open", "done", "overdue"] as const;
export const workPeriods = ["any", "today", "tomorrow", "this_week", "next_week"] as const;
export type WorkRequest = {
  assignee: string | null;
  assigneeRole?: "project_leader";
  status: typeof workStates[number];
  period: typeof workPeriods[number];
};

const taskWords = /\b(tasks?|cong viec|viec|dau viec|assignments)\b/u;
const myWork = /\b(my (?:open |current |pending |assigned )?(?:tasks?|assignments)|assigned to me|am i (?:currently )?(?:assigned|working on)|(?:do|did) i have (?:any )?(?:tasks?|assignments)|(?:toi|minh|tui|em) (?:(?:hien tai|hien|dang|da|vua) )?(?:co )?(?:duoc giao|con (?:\w+ )?(?:viec|tasks?))|(?:viec|tasks?) (?:nao )?(?:cua (?:toi|minh|tui|em)|(?:duoc )?giao cho (?:toi|minh|tui|em)|(?:gan|phan) (?:cho )?(?:toi|minh|tui|em)))\b/u;
const teamWords = /\b(?:each (?:person|member|teammate)|every(?:one| member)|per (?:person|member)|by (?:person|assignee|member)|tung (?:nguoi|thanh vien)|moi (?:nguoi|thanh vien)|phan cong nhom)\b/u;
const roles = /\b(?:role|roles|vai tro|chuc vu)\b/u;
const roster = /\b(?:members?|team|thanh vien|nhan su|nhom)\b/u;
const tutorial = /\b(?:cach|huong dan|lam sao de xem|chi (?:toi|minh) cach|how to|how (?:do|can) i (?:find|view|see|assign|create)|where (?:do|can) i (?:find|view|see))\b/u;
const otherOperation = /\b(?:tao|sua|xoa) (?:task|cong viec)|\b(?:draft|create|delete|edit) (?:a |my |the )?task\b|\b(?:who (?:assigned|gave)|ai (?:da )?giao)\b/u;
const detailedCriteria = /\b(?:depends on|blocked by|dependency|dependencies|phu thuoc|rang buoc|estimate|priority|uu tien|uoc tinh|workload capacity|nang luc lam viec)\b/u;

export function planWorkQuestion(question: string, previous = ""): WorkRequest | null {
  const text = normalizeQuestion(question);
  if (tutorial.test(text) || otherOperation.test(text) || detailedCriteria.test(text)) return null;
  const followUp = followUpPattern.test(text) && /\b(week|today|tomorrow|overdue|completed|pending|tuan|hom nay|ngay mai|qua han|hoan thanh|viec|tasks?)\b/u.test(text);
  const self = myWork.test(text) || followUp && myWork.test(normalizeQuestion(previous)) && !teamWords.test(text);
  const team = teamWords.test(text) && (roles.test(text) || taskWords.test(text)) || roles.test(text) && roster.test(text) && !myWork.test(text);
  if (!self && !team) return null;
  const status = /\b(overdue|past due|qua han|tre han)\b/u.test(text) ? "overdue"
    : /\b(done|completed|finished|da xong|da hoan thanh)\b/u.test(text) ? "done"
      : /\b(open|pending|remaining|unfinished|chua xong|chua hoan thanh|con lai|con (?:viec|tasks?))\b/u.test(text) ? "open" : "any";
  const period = /\b(next week|tuan sau|tuan toi)\b/u.test(text) ? "next_week"
    : /\b(this week|tuan nay)\b/u.test(text) ? "this_week"
      : /\b(tomorrow|ngay mai)\b/u.test(text) ? "tomorrow"
        : /\b(today|hom nay)\b/u.test(text) ? "today" : "any";
  return { assignee: self && !team ? "me" : null, status, period };
}

export async function planNamedWork(question: string, access: ProjectAccess, userId: string, language: AnswerLanguage, previous = "") {
  const text = normalizedWords(question);
  const followUp = followUpPattern.test(text) && /\b(?:week|today|tomorrow|tuan|ngay mai|hom nay|qua han|overdue)\b/u.test(text);
  const lookup = /\b(?:duoc giao|dang lam|dang xu ly|phu trach|assigned|working on|assigned to)\b/u;
  const subjectText = lookup.test(text) ? text : followUp ? normalizedWords(previous) : "";
  if (!lookup.test(subjectText) || tutorial.test(subjectText) || otherOperation.test(subjectText) || detailedCriteria.test(subjectText) ||
    !/\b(?:what|which|gi|nao|bao nhieu|nhung|cac)\b/u.test(subjectText) || /^(?:ai|who)\b/u.test(subjectText)) return null;
  const scopes = await workProjectScopes(access, userId);
  const users = await User.find({ _id: { $in: [...new Set(scopes.flatMap(projectMemberIds))] } }).select("name").lean();
  const names = users.filter((person) => ` ${subjectText} `.includes(` ${normalizedWords(person.name)} `));
  const longest = Math.max(0, ...names.map((person) => normalizedWords(person.name).length));
  const candidates = names.filter((person) => normalizedWords(person.name).length === longest);
  if (!candidates.length) return null;
  if (candidates.length > 1) return {
    answer: language === "vi" ? "Có nhiều thành viên trùng tên trong phạm vi này. Bạn muốn hỏi người nào? Chọn dự án con liên quan nếu biết." :
      "Multiple members share that name. Which person do you mean? Select their subproject if you know it.",
    sources: [], generation: "conversation",
  } satisfies ProjectAnswer;
  const mine = planWorkQuestion(`my tasks ${text}`, previous);
  return readWorkReport(access, userId, { status: mine?.status ?? "any", period: mine?.period ?? "any", assignee: candidates[0].name }, language);
}

export async function workProjectScopes(access: ProjectAccess | null, userId: string) {
  const current = access?.project;
  const program = current?.kind === "hierarchical" && !current.parentProject;
  if (current && !program) return [current];
  const visible = await Project.find({
    _id: { $in: await accessibleProjectIds(userId) },
    deletedAt: null,
    ...(current && { parentProject: current._id }),
  }).select("name kind parentProject owner manager members").sort({ name: 1, _id: 1 }).lean();
  return current ? [current, ...visible] : visible;
}

export function taskScopeFilter(scopes: readonly { _id: Types.ObjectId }[]) {
  return { project: scopes.length === 1 ? scopes[0]._id : { $in: scopes.map((project) => project._id) } };
}

const taskLabels: Record<TaskWorkflowStatus, { vi: string; en: string }> = {
  todo: { vi: "Cần làm", en: "To do" }, doing: { vi: "Đang làm", en: "In progress" },
  review: { vi: "Chờ duyệt", en: "In review" }, changes: { vi: "Cần sửa", en: "Changes requested" },
  done: { vi: "Hoàn thành", en: "Done" },
};
type WorkRow = { _id: Types.ObjectId; project: Types.ObjectId; title: string; status: TaskWorkflowStatus; assignee?: Types.ObjectId; dueAt?: Date };
type WorkTotals = { _id: Types.ObjectId | null; count: number; done: number };

export async function readWorkReport(
  access: ProjectAccess | null, userId: string, request: WorkRequest, language: AnswerLanguage, now = new Date(),
): Promise<ProjectAnswer | null> {
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const { status, period } = request;
  const mine = request.assignee === "me" && !request.assigneeRole;
  if (!access && !mine) return null;
  const scopes = await workProjectScopes(access, userId);
  const people = mine ? [] : await User.find({ _id: { $in: [...new Set(scopes.flatMap(projectMemberIds))] } })
    .select("name").sort({ name: 1, _id: 1 }).lean();
  const lead = request.assigneeRole && access ? idOf(access.project.parentProject ? access.project.manager : access.project.owner) : null;
  const selected = request.assigneeRole ? people.filter((person) => idOf(person._id) === lead)
    : request.assignee && !mine
    ? people.filter((person) => normalizeQuestion(person.name) === normalizeQuestion(request.assignee!))
    : [];
  if ((request.assigneeRole || request.assignee && !mine) && selected.length !== 1) return null;
  const target = mine ? userId : selected.length ? idOf(selected[0]._id) : undefined;
  const dbId = (id: string) => Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : id;
  const dayMs = 86_400_000;
  const week = workloadWeekStart(+now);
  const today = vietnamDayStart(+now);
  const dateRange = period === "today" ? [today, today + dayMs]
    : period === "tomorrow" ? [today + dayMs, today + 2 * dayMs]
      : period === "this_week" ? [week, week + workloadWeekMs]
        : period === "next_week" ? [week + workloadWeekMs, week + 2 * workloadWeekMs] : null;
  const dateField = status === "done" ? "completedAt" : "dueAt";
  const dateFilter = dateRange ? { $gte: new Date(dateRange[0]), $lt: new Date(dateRange[1]) } : {};
  const match = {
    ...taskScopeFilter(scopes), ...(target && { assignee: dbId(target) }),
    ...(status === "done" && { status: "done" }),
    ...((status === "open" || status === "overdue") && { status: { $ne: "done" } }),
    ...(dateRange && { [dateField]: dateFilter }),
    ...(status === "overdue" && { dueAt: { ...dateFilter, $lt: new Date(Math.min(+now, dateRange?.[1] ?? +now)) } }),
  };
  const shownPeople = (selected.length ? selected : people).slice(0, 15);
  const sampleSize = target ? 8 : 4;
  const [report, memberships] = await Promise.all([
    scopes.length ? Task.aggregate<{ counts: WorkTotals[]; samples: WorkRow[] }>([
      { $match: match },
      { $facet: {
        counts: [{ $group: { _id: "$assignee", count: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } }],
        samples: [
          ...(target ? [] : [{ $match: { assignee: { $in: shownPeople.map((person) => person._id) } } }]),
          { $project: { title: 1, project: 1, status: 1, assignee: 1, dueAt: 1 } },
          { $set: { sortDue: { $ifNull: ["$dueAt", new Date("9999-12-31T00:00:00Z")] } } },
          { $group: { _id: "$assignee", examples: { $topN: { n: sampleSize, sortBy: { sortDue: 1, _id: 1 }, output: "$$ROOT" } } } },
          { $unwind: "$examples" }, { $replaceWith: "$examples" },
        ],
      } },
    ]) : [],
    shownPeople.length ? ProjectMember.find({ project: { $in: scopes.map((scope) => scope._id) }, user: { $in: shownPeople.map((person) => person._id) } })
      .select("project user role").lean() : [],
  ]);
  const { counts = [], samples = [] } = report[0] ?? {};
  const byUser = new Map(counts.map((row) => [idOf(row._id), row]));
  const projectNames = new Map(scopes.map((scope) => [idOf(scope._id), scope.name]));
  const sources: ProjectAnswerSource[] = [];
  const heading = access
    ? t(`Dự án “${access.project.name}”${scopes.length > 1 ? " và các dự án con bạn có quyền xem" : ""}`,
      `“${access.project.name}”${scopes.length > 1 ? " and its accessible subprojects" : ""}`)
    : t("Tất cả dự án bạn có quyền xem", "All projects you can access");
  const filters = [
    status === "open" && t("chưa hoàn thành", "unfinished"),
    status === "overdue" && t("quá hạn", "overdue"),
    status === "done" && t("đã hoàn thành", "completed"),
    period === "today" && t("hôm nay", "today"),
    period === "tomorrow" && t("ngày mai", "tomorrow"),
    period === "this_week" && t("tuần này", "this week"),
    period === "next_week" && t("tuần tới", "next week"),
  ].filter(Boolean).join(" ");
  const list = (id: string) => samples.filter((row) => idOf(row.assignee) === id).map((row) => {
    const projectId = idOf(row.project);
    const detail = [
      scopes.length > 1 && projectNames.get(projectId),
      taskLabels[row.status]?.[language],
      row.dueAt && t(`Hạn ${answerDate(row.dueAt, language, true)}`, `Due ${answerDate(row.dueAt, language, true)}`),
    ].filter(Boolean).join(" · ");
    sources.push({ kind: "task", id: idOf(row._id), projectId, title: row.title, excerpt: detail });
    return `• ${row.title}${detail ? ` · ${detail}` : ""} [${sources.length}]`;
  });
  const more = (count: number, examples: number) => count > examples
    ? t(`Hiển thị ${examples}/${count} công việc.`, `Showing ${examples} of ${count} tasks.`) : "";
  const summary = (count: number, completed: number) =>
    t(`${count} công việc${filters ? ` ${filters}` : ""}${count && status === "any" ? `, ${completed} đã hoàn thành` : ""}`,
      `${count} ${count === 1 ? "task" : "tasks"}${filters ? ` (${filters})` : ""}${count && status === "any" ? `, ${completed} completed` : ""}`);
  if (mine) {
    const count = byUser.get(userId)?.count ?? 0;
    const examples = list(userId);
    if (access) sources.push({ kind: "project", id: idOf(access.project._id), title: access.project.name, projectTab: "progress", excerpt: summary(count, byUser.get(userId)?.done ?? 0) });
    else sources.push({ kind: "task_list", id: "my-tasks", title: t("Việc của tôi", "My tasks"), excerpt: summary(count, byUser.get(userId)?.done ?? 0),
      guideDestination: { area: "app", view: "myTasks" } });
    const answer = count
      ? t(`Bạn được giao ${summary(count, byUser.get(userId)?.done ?? 0)}.`, `You have ${summary(count, byUser.get(userId)?.done ?? 0)} assigned to you.`)
      : t(`Bạn không có công việc nào được giao${filters ? ` ${filters}` : ""} trong phạm vi này.`,
        `You have no tasks assigned to you${filters ? ` (${filters})` : ""} in this scope.`);
    return { generation: "summary", answer: [heading, answer, ...examples, more(count, examples.length)].filter(Boolean).join("\n"), sources };
  }

  const current = access!.project;
  const rootOwner = idOf(access!.root?.owner ?? current.owner);
  const currentIds = new Set(projectMemberIds(current));
  const rolesByMember = new Map(memberships.map((row) => [`${idOf(row.project)}:${idOf(row.user)}`, row.role]));
  const sections = shownPeople.map((person) => {
    const id = idOf(person._id);
    const totals = byUser.get(id);
    const count = totals?.count ?? 0;
    const leads = scopes.filter((scope) => scope.parentProject && idOf(scope.manager) === id && rolesByMember.get(`${idOf(scope._id)}:${id}`) === "MANAGER");
    const role: ProjectRole = current.kind !== "hierarchical" ? id === idOf(current.owner) ? "OWNER" : "MEMBER"
      : id === rootOwner ? "DIRECTOR" : leads.some((scope) => idOf(scope._id) === idOf(current._id)) ? "MANAGER" : "EMPLOYEE";
    const childRoles = leads.filter((scope) => idOf(scope._id) !== idOf(current._id)).map((scope) => scope.name);
    const roleText = [
      currentIds.has(id) && projectRoleLabels[role][language],
      childRoles.length && t(`Phụ trách ${childRoles.join(", ")}`, `Leads ${childRoles.join(", ")}`),
    ].filter(Boolean).join(" · ");
    const examples = list(id);
    return [`${person.name}${roleText ? ` · ${roleText}` : ""} · ${summary(count, totals?.done ?? 0)}`, ...examples, more(count, examples.length)]
      .filter(Boolean).join("\n");
  });
  const headCount = t(`${currentIds.size} thành viên trong dự án đang mở.`, `${currentIds.size} members in the current project.`);
  sources.push({ kind: "project", id: idOf(current._id), projectTab: "members", title: current.name, excerpt: headCount });
  const unassigned = byUser.get("")?.count ?? 0;
  return { generation: "summary", answer: [
    heading, headCount, ...sections,
    !target && unassigned > 0 && t(`${unassigned} công việc chưa phân công.`, `${unassigned} unassigned tasks.`),
    !target && people.length > shownPeople.length && t(`Hiển thị ${shownPeople.length}/${people.length} người trong phạm vi đang xem.`,
      `Showing ${shownPeople.length} of ${people.length} people in scope.`),
  ].filter(Boolean).join("\n\n"), sources };
}
