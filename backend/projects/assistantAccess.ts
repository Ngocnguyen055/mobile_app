import type { Express } from "express";
import { z } from "zod";
import { assistantLevels, type AssistantLevel } from "../../shared/assistantAccess.ts";
import type { ProjectAnswer } from "../../shared/projectAnswers.ts";
import { User } from "../models.ts";
import { HttpError, idOf } from "../projectAccess.ts";
import { normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { workProjectScopes } from "./answerWork.ts";

const levelInput = z.object({ level: z.enum(assistantLevels), direct: z.boolean().default(false) }).strict();
export async function directAccess(user: string) {
  return !!await User.exists({ _id: user, assistantLevel: "confirm", assistantDirect: true });
}
export async function readAssistantLevel(user: string): Promise<AssistantLevel> {
  const row = await User.findById(user).select("+assistantLevel").lean();
  if (!row) throw new HttpError(401, "Account unavailable");
  return row.assistantLevel === "read" || row.assistantLevel === "confirm" ? row.assistantLevel : "guide";
}
export function installAssistantSettings(app: Express) {
  app.get("/me/assistant-access", async (req, res) => {
    const level = await readAssistantLevel(req.userId!);
    res.set("Cache-Control", "no-store").json({ level, direct: level === "confirm" && await directAccess(req.userId!) });
  });
  app.put("/me/assistant-access", async (req, res) => {
    const input = levelInput.parse(req.body);
    const level = input.level;
    const direct = level === "confirm" && input.direct;
    const result = await User.updateOne({ _id: req.userId! }, { $set: { assistantLevel: level, assistantDirect: direct } });
    if (!result.matchedCount) throw new HttpError(401, "Account unavailable");
    return res.set("Cache-Control", "no-store").json({ level, direct });
  });
}

export function accessHint(level: "guide" | "read", language: AnswerLanguage): ProjectAnswer {
  const vi = language === "vi";
  const answer = level === "guide"
    ? vi ? "Mình đang ở chế độ hướng dẫn. Để tra cứu dữ liệu của bạn, chọn mức 2 trong Cài đặt → Quyền trợ lý."
      : "I’m in guide mode. To look up your data, select level 2 in Settings → Assistant access."
    : vi ? "Bạn đang cho phép tra cứu. Chọn mức 3 trong Cài đặt → Quyền trợ lý để chuẩn bị bản nháp và xác nhận trước khi lưu."
      : "Read access is enabled. Choose level 3 in Settings → Assistant access to prepare drafts and confirm before saving.";
  return { answer, generation: "conversation", sources: [{ kind: "help", id: "assistant-settings",
    title: vi ? "Quyền trợ lý" : "Assistant access", excerpt: vi ? "Mở Cài đặt" : "Open Settings",
    guideDestination: { area: "account", page: "settings" } }] };
}

export async function projectCount(question: string, user: string, language: AnswerLanguage): Promise<ProjectAnswer | null> {
  const text = normalizeQuestion(question);
  if (!/\b(?:(?:how many|number of|count(?: of)?) (?:my )?(?:projects|subprojects)|(?:bao nhieu|may|so luong) (?:du an|project)|du an (?:toi|minh) (?:da |dang )?tham gia la bao nhieu)\b/.test(text)) return null;
  if (/\b(?:overdue|late|completed|active|archived|owned|manage|qua han|lam chu|quan ly|luu tru|hoan thanh|thang|week|month|year|nam nay|tuan|co ten|named|belong|of (?!mine)|cua (?!toi|minh))\b/.test(text)) return null;
  if (!/\b(?:mine|i|my|toi|minh|em)\b/.test(text) || /["“”]/.test(text) ||
      /\b(?:have i created|i created|do i own|toi tao|minh tao|tasks?|cong viec|joined by|last|yesterday|hom qua)\b/.test(text)) return null;
  const projects = await workProjectScopes(null, user);
  const joined = projects.filter(project =>
    idOf(project.owner) === user || project.members.some(member => idOf(member) === user));
  const subOnly = /\b(?:subprojects|du an con)\b/.test(text);
  const rows = joined.filter(project => Boolean(project.parentProject) === subOnly);
  const owned = rows.filter(project => idOf(project.owner) === user).length;
  const vi = language === "vi";
  const sources = rows.slice(0, 12).map(project => ({
    kind: "project" as const,
    id: idOf(project._id),
    title: project.name,
    excerpt: idOf(project.owner) === user
      ? (vi ? "Chủ dự án" : "Owner")
      : (vi ? "Thành viên" : "Member"),
  }));

  const count = rows.length;
  const children = subOnly ? count : joined.length - count;
  const noun = (n: number, name: string) => `${n} ${name}${n === 1 ? "" : "s"}`;
  const lines = [];
  if (subOnly) {
    lines.push(vi ? `Bạn tham gia ${count} dự án con.` : `You have joined ${noun(count, "subproject")}.`);
  } else {
    lines.push(vi ? `Bạn tham gia ${count} dự án chính.` : `You have joined ${noun(count, "project")}.`);
    if (owned) lines.push(vi ? `Bạn là chủ của ${owned} dự án trong số này.` : `You own ${owned} of them.`);
    if (children) lines.push(vi ? `Bạn còn tham gia ${children} dự án con.` : `You also participate in ${noun(children, "subproject")}.`);
  }

  const scope = vi ? "Đã tính cả dự án lưu trữ, bỏ qua thùng rác và lời mời chưa nhận."
    : "Includes archived projects. Excludes trash and pending invitations.";
  const limit = count > sources.length
    ? (vi ? `Hiển thị ${sources.length} kết quả đầu.` : `Showing the first ${sources.length} results.`)
    : "";
  return { generation: "summary", sources, answer: [lines.join(" "), scope, limit].filter(Boolean).join("\n") };
}
