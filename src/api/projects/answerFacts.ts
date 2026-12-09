import { Project, Task, User } from "../models.ts";
import { accessibleProjectIds, idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { describeProjectViewerAccess } from "./answerAccess.ts";

export type AnswerLanguage = "vi" | "en";
export const normalizeQuestion = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

export const projectFactFields = ["overview", "leader", "owner", "created", "updated", "members", "memberCount", "progress", "resources", "children", "status", "viewerAccess"] as const;
type FactTopic = typeof projectFactFields[number];

const projectWords = /\b(project|program|portfolio|du an)\b/u;
const contentWords = /\b(tasks?|cong viec|viec cua|viec nao|files?|documents?|tep|tai lieu|meetings?|cuoc hop|events?|su kien|posts?|bai viet|channels?|kenh|messages?|tin nhan)\b/u;
const dateQuestion = /\b(when|what date|how long|tu khi nao|luc nao|khi nao|ngay nao|bao gio|hom nao|thoi diem)\b/u;
const peopleQuestion = /\b(who|whose|name|ai|nguoi nao|la ai|nhung ai)\b/u;
const countQuestion = /\b(how many|number of|bao nhieu|so luong|tong so|may (?:nguoi|thanh vien|du an|cong viec))\b/u;

export function asksAboutViewerAccess(question: string) {
  const text = normalizeQuestion(question);
  return /\bmy (?:current |effective |project )?(?:roles?|permissions?|access rights)\b/u.test(text) ||
    /\b(?:what|which) (?:roles?|permissions?|access rights) (?:do i have|am i (?:granted|assigned))\b/u.test(text) ||
    /\b(?:vai tro|quyen(?: han)?) cua (?:toi|minh|em|tui|tai khoan nay)\b/u.test(text) ||
    /\b(?:toi|minh|em|tui|tai khoan nay) (?:hien tai |dang )?(?:co|giu|duoc cap) (?:nhung )?(?:vai tro|quyen gi|quyen han nao)\b/u.test(text) ||
    /^(who am i in (this|the) project|what can i do in (this|the) project|toi (?:la ai|lam duoc gi) trong du an(?: nay)?)[?!. ]*$/u.test(text);
}

export function projectFactTopics(question: string, name: string, previous = ""): FactTopic[] {
  const input = normalizeQuestion(question).replace(/[.!?]+$/u, "").trim();
  const projectName = normalizeQuestion(name);
  const escapedName = projectName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const text = projectName ? input.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapedName}(?![\\p{L}\\p{N}])`, "gu"), "this project") : input;
  const explicitProject = projectWords.test(text);
  const refersToContent = contentWords.test(text) && !/\b(tasks?|cong viec) (completed|done|da hoan thanh)\b/u.test(text);
  const previousWasAboutContent = contentWords.test(normalizeQuestion(previous));
  if (!explicitProject && previousWasAboutContent && /\b(it|its|there|do|cai nay|no)\b/u.test(text)) return [];
  const topics = new Set<FactTopic>();
  const progress = /\b(progress(ing)?|completion rate|tien do|ty le hoan thanh|phan tram|bao nhieu (cong viec|viec|task)|how many tasks|number of tasks)\b/u.test(text);
  if (progress && !/\b(overdue|qua han|tre han|assigned to|cua toi|giao cho|this week|tuan nay)\b/u.test(text)) topics.add("progress");
  if (refersToContent) return [...topics];
  const leader = /\b(lead(ers?|s|ing)?|leading|manag(er|es|ing)|in charge|responsible|phu trach|quan ly|truong nhom|dieu hanh|dau moi)\b/u.test(text);
  const owner = /\b(own(er|s)?|chu du an|so huu|chu so huu)\b/u.test(text);
  const ownerPrompt = /^(owner|project owner|who(?:'s| is) the owner|chu du an|ai la chu du an)$/u.test(text);
  const leadPrompt = /^(?:project )?(?:lead(?:er)?|manager|nguoi phu trach|phu trach)$|^(?:who(?:'s| is) (?:the )?(?:lead(?:er)?|manager|in charge)|ai phu trach|nguoi phu trach la ai)$/u.test(text);
  if (owner && (explicitProject && peopleQuestion.test(text) || ownerPrompt)) topics.add("owner");
  if (leader && (explicitProject && peopleQuestion.test(text) || leadPrompt)) topics.add("leader");
  const created = /\b(creat(e|ed|ion)|founded|established|set up|lap ra|lap|thanh lap|tao|khoi tao)\b/u.test(text);
  if (created && (dateQuestion.test(text) || /\b(creation date|created date|ngay tao|ngay thanh lap)\b/u.test(text))) topics.add("created");
  const updated = /\b(updat(e|ed)|modified|cap nhat|chinh sua)\b/u.test(text);
  if (updated && (dateQuestion.test(text) || /\b(last update|ngay cap nhat)\b/u.test(text))) topics.add("updated");
  const memberWords = /\b(members?|participants?|thanh vien|nhan su|tham gia|teammates?)\b/u;
  if (countQuestion.test(text) && (memberWords.test(text) || /\b(nguoi|people|team size)\b/u.test(text))) topics.add("memberCount");
  else if (memberWords.test(text) && (peopleQuestion.test(text) || /^(members|thanh vien|team members)$/u.test(text))) topics.add("members");
  if (/\b(budget|spending|spent|planned hours|actual hours|resources|ngan sach|chi phi|da chi|nguon luc|gio ke hoach|gio thuc te)\b/u.test(text)) topics.add("resources");
  if (/\b(subprojects?|child projects?|du an con|du an nhanh)\b/u.test(text) &&
    (peopleQuestion.test(text) || countQuestion.test(text) || /\b(which|what|list|cac|danh sach|co)\b/u.test(text))) topics.add("children");
  if (/\b(archived|read.only|luu tru|chi (doc|xem)|trang thai du an|project status|status of this project)\b/u.test(text)) topics.add("status");
  if (topics.size) return [...topics];
  const overview = /\b(overview|summari[sz]e|summary|purpose|describe|tell me about|main content|main idea|scope|tom tat|tong quan|gioi thieu|muc dich|mo ta|noi dung chinh|noi dung cua du an)\b/u.test(text);
  const definition = /^(?:what(?:'s| is) (?:this |the |our )?project(?: about)?|(?:du an(?: nay)?|this project) (?:la gi|la du an gi|ve gi|lam gi))$/u.test(text);
  if ((explicitProject && (overview || definition)) ||
    /^(overview|tom tat|tong quan)$/u.test(text)) return ["overview"];
  return [];
}

export function answerDate(date: Date, language: AnswerLanguage, time = false) {
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : "vi-VN", {
    dateStyle: "long", ...(time && { timeStyle: "short" }), timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export async function getProjectFacts(access: ProjectAccess, userId: string, language: AnswerLanguage, topics: readonly FactTopic[]) {
  const { project, root, archived, role, permissions } = access;
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const parentOwner = idOf(root?.owner || project.owner);
  const lead = idOf(project.parentProject ? project.manager : project.owner);
  const members = projectMemberIds(project);
  const hasChildren = project.kind === "hierarchical" && !project.parentProject;
  const descendants = hasChildren && (topics.includes("overview") || topics.includes("progress") || topics.includes("children"))
    ? await Project.find({ parentProject: project._id, _id: { $in: await accessibleProjectIds(userId) }, deletedAt: null })
        .select("name").sort({ name: 1 }).lean()
    : [];
  const peopleIds = new Set([
    ...(topics.includes("owner") ? [parentOwner] : []),
    ...(topics.includes("leader") ? [lead] : []),
    ...(topics.includes("members") ? members : []),
  ].filter(Boolean));
  const includeProgress = topics.includes("overview") || topics.includes("progress");
  const taskProjects = [project._id, ...descendants.map((child) => child._id)];
  const [users, counts] = await Promise.all([
    peopleIds.size ? User.find({ _id: { $in: [...peopleIds] } }).select("name").sort({ name: 1, _id: 1 }).lean() : [],
    includeProgress ? Task.aggregate<{ total: number; completed: number }>([
      { $match: taskProjects.length === 1 ? { project: project._id } : { project: { $in: taskProjects } } },
      { $group: { _id: null, total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } },
    ]) : [],
  ]);
  const names = new Map(users.map((user) => [idOf(user._id), user.name]));
  const { total, completed } = counts[0] ?? { total: 0, completed: 0 };
  const progress = total === 0
    ? t("Dự án này chưa có công việc.", "This project has no tasks yet.")
    : t(`Đã hoàn thành ${completed}/${total} công việc.`, `${completed} of ${total} tasks completed.`);
  const description = project.description?.trim();
  const formatMoney = (amount: number) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "vi-VN", {
      style: "currency", currency: /^[A-Z]{3}$/.test(project.currency ?? "") ? project.currency : "VND",
    }).format(amount);
  const memberNames = members.map((id) => names.get(id)).filter(Boolean);
  const shownNames = memberNames.slice(0, 20).join(", ");
  const lines: Record<FactTopic, [string, ProjectAnswerSource["projectTab"]]> = {
    overview: [
      `${project.name}\n\n${description || t("Dự án này chưa có mô tả.", "This project has no description yet.")}\n\n${progress}`, "overview",
    ],
    owner: [
      names.has(parentOwner)
        ? project.parentProject
          ? t(`Chủ dự án tổng là ${names.get(parentOwner)}.`, `The parent program owner is ${names.get(parentOwner)}.`)
          : t(`Chủ dự án là ${names.get(parentOwner)}.`, `The project owner is ${names.get(parentOwner)}.`)
        : t("Chưa có thông tin tên chủ dự án.", "The project owner’s name is unavailable."),
      "members",
    ],
    leader: [
      names.has(lead)
        ? t(`Người phụ trách dự án là ${names.get(lead)}.`, `The project lead is ${names.get(lead)}.`)
        : project.parentProject && !lead
          ? t("Dự án con này chưa được chỉ định người phụ trách.", "This subproject has no assigned lead yet.")
          : t("Chưa có thông tin tên người phụ trách.", "The project lead’s name is unavailable."),
      "members",
    ],
    created: [
      project.createdAt
        ? t(`Dự án “${project.name}” được tạo vào ${answerDate(project.createdAt, language, true)} (giờ Việt Nam).`,
            `“${project.name}” was created on ${answerDate(project.createdAt, language, true)} (Vietnam time).`)
        : t("DayMate chưa có ngày tạo cho dự án này.", "DayMate has no creation date for this project."),
      "overview",
    ],
    updated: [
      project.updatedAt
        ? t(`Thông tin dự án được cập nhật lần cuối vào ${answerDate(project.updatedAt, language, true)} (giờ Việt Nam).`,
            `The project record was last updated on ${answerDate(project.updatedAt, language, true)} (Vietnam time).`)
        : t("DayMate chưa có thời điểm cập nhật cho dự án này.", "DayMate has no last updated time for this project."),
      "overview",
    ],
    members: [
      shownNames
        ? t(`Thành viên: ${shownNames}.`, `Members: ${shownNames}.`) +
          (memberNames.length > 20 ? t(` Hiển thị 20 trong số ${memberNames.length} người.`, ` Showing 20 of ${memberNames.length} people.`) : "")
        : t("Chưa có tên thành viên để hiển thị.", "No member names are available."),
      "members",
    ],
    memberCount: [t(`Dự án có ${members.length} thành viên.`, `The project has ${members.length} ${members.length === 1 ? "member" : "members"}.`), "members"],
    progress: [progress + (descendants.length ? t(" Bao gồm các dự án con bạn được xem.", " This includes subprojects you can access.") : ""), hasChildren ? "children" : "progress"],
    resources: [
      t(`Ngân sách kế hoạch: ${formatMoney(project.plannedBudget ?? 0)}. Đã chi: ${formatMoney(project.spentBudget ?? 0)}. Giờ kế hoạch: ${project.plannedHours ?? 0}. Giờ thực tế: ${project.actualHours ?? 0}.`,
        `Planned budget: ${formatMoney(project.plannedBudget ?? 0)}. Spent: ${formatMoney(project.spentBudget ?? 0)}. Planned hours: ${project.plannedHours ?? 0}. Actual hours: ${project.actualHours ?? 0}.`),
      "resources",
    ],
    children: [
      descendants.length
        ? t(`Bạn có quyền xem ${descendants.length} dự án con: ${descendants.slice(0, 15).map((child) => child.name).join(", ")}.`,
          `Subprojects you can access (${descendants.length}): ${descendants.slice(0, 15).map((child) => child.name).join(", ")}.`) +
          (descendants.length > 15 ? t(" Hiển thị 15 dự án đầu tiên.", " Showing the first 15.") : "")
        : hasChildren
          ? role === "DIRECTOR"
            ? t("Dự án tổng này chưa có dự án con.", "This program has no subprojects yet.") +
              (permissions.createChildren && !archived ? t(" Bạn có quyền tạo dự án con.", " You can create subprojects.") : "")
            : t("Hiện bạn chưa có dự án con nào có quyền mở.", "You currently have no subprojects you can open.")
          : t("Dự án đang mở không phải là dự án tổng.", "The open project cannot contain subprojects."),
      hasChildren ? "children" : "overview",
    ],
    status: [
      archived ? t("Dự án đã được lưu trữ và chỉ có thể xem.", "The project is archived and read-only.")
        : t("Dự án đang hoạt động.", "The project is active."),
      "overview",
    ],
    get viewerAccess(): [string, ProjectAnswerSource["projectTab"]] {
      return [describeProjectViewerAccess(access, userId, language), "members"];
    },
  };
  return topics.map((topic) => {
    const [answer, projectTab] = lines[topic];
    return { answer, source: {
      id: idOf(project._id), kind: "project", projectTab, title: project.name,
      excerpt: (topic === "overview" ? description || progress : answer).slice(0, 720),
    } satisfies ProjectAnswerSource };
  });
}

export function answerFromFacts(facts: Awaited<ReturnType<typeof getProjectFacts>>): ProjectAnswer {
  return {
    answer: facts.map((fact, index) => `${fact.answer} [${index + 1}]`).join("\n\n"),
    sources: facts.map((fact) => fact.source),
    generation: "summary",
  };
}
