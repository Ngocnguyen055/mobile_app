import type { ProjectAnswer } from "../../shared/projectAnswers.ts";
import { normalizeQuestion } from "./answerFacts.ts";

// Keep the original spelling for titles. Only the command prefix is accent folded.
const requestPrefix = /^(?:(?:please|hay|vui long|nho ban|(?:giup|cho) (?:minh|toi|em|to|tui)|ban (?:oi,?|co the)|can you|could you|(?:toi|minh|em|to|tui) (?:muon|can)) )+/;
const beneficiary = /^(?:(?:giup|ho|cho)(?: cho)? (?:toi|minh|em|to|tui|anh|chi)|me) /;

export function assistantCommand(input: string) {
  const original = input.normalize("NFC").replace(/\s+/gu, " ").trim();
  const text = normalizeQuestion(original);
  const command = text.replace(requestPrefix, "");
  const action = /^(?:tao|them|dat|len|lap|xep|sap xep|khoi tao|duyet|xoa|huy|sua|create|book|schedule|plan|add) /.exec(command);
  if (!action) return { command, original: original.slice(text.length - command.length) };
  const object = command.slice(action[0].length).replace(beneficiary, "");
  return { command: action[0] + object, original: action[0] + original.slice(text.length - object.length) };
}

export const followUpPattern = /^(?:and|what about|how about|con|va|the|vay)\b|\b(?:that (?:task|project|event|file)|(?:viec|du an|su kien|tep) do)\b/u;
export const allProjectsPattern = /\b(?:all (?:my |accessible )?projects|across (?:all |my )?projects|every project|tat ca (?:cac )?du an|toan bo (?:cac )?du an|moi du an|toan app|toan bo daymate)\b/u;
export const projectContextPattern = /\b(?:projects?|programs?|du an|team|members?|nhom|thanh vien|phan quyen)\b/u;
export const approvalHistoryQuestion = /\b(?:who (?:actually |has )?(?:approved|reviewed|signed off)|(?:da|tung) (?:duyet|phe duyet|nghiem thu)|(?:lich su|nguoi) (?:duyet|nghiem thu))\b/u;
export const approvalPermission = /\b(?:who (?:can|may|is allowed to) (?:approve|review)|(?:quyen|duoc phep) (?:duyet|phe duyet|nghiem thu))\b/u;

export function questionParts(question: string) {
  const markers = /\?\s+|;\s*|,?\s+(?:and|và|rồi|đồng thời|còn)\s+(?=(?:how|where|can you|who|which|what|show me|làm (?:sao|thế nào)|cách|ai |hãy |chỉ |kiểm tra|cho (?:tôi|mình) (?:biết|xem)|tôi |mình ))/giu;
  const parts = question.split(markers).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 && parts.length <= 3 ? parts : [question];
}

export function combineProjectAnswers(answers: readonly ProjectAnswer[]): ProjectAnswer {
  const result: ProjectAnswer = { answer: "", sources: [], generation: "summary" };
  const texts = answers.map((part) => {
    const refs = part.sources.map((source) => {
      const existing = result.sources.findIndex((row) => row.kind === source.kind && row.id === source.id &&
        row.projectTab === source.projectTab && row.url === source.url && row.excerpt === source.excerpt);
      return existing >= 0 ? existing + 1 : result.sources.push(source);
    });
    result.taskDraft ??= part.taskDraft;
    return part.answer?.replace(/\[(\d+)\]/gu, (raw, index: string) => refs[Number(index) - 1] ? `[${refs[Number(index) - 1]}]` : raw);
  });
  result.answer = texts.filter(Boolean).join("\n\n");
  return result;
}

export function normalizedWords(text: string) {
  return normalizeQuestion(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function namedProjects<T extends { name: string }>(projects: readonly T[], text: string) {
  const query = ` ${normalizedWords(text)} `;
  const matches = projects.filter((project) => query.includes(` ${normalizedWords(project.name)} `));
  // A full project title takes precedence over a shorter name it contains.
  return matches.filter((candidate) => !matches.some((other) => normalizedWords(other.name) !== normalizedWords(candidate.name) &&
    ` ${normalizedWords(other.name)} `.includes(` ${normalizedWords(candidate.name)} `)));
}

export function quotedProjectName(text: string) {
  return /\b(?:du an|project|program)\s*:?\s*["“]([^"”]+)["”]/u.exec(text)?.[1] ??
    /["“]([^"”]+)["”]\s+(?:du an|project)\b/u.exec(text)?.[1];
}

export function carriedProjectName(question: string, earlierQuestions: readonly string[]) {
  const text = normalizeQuestion(question);
  const named = quotedProjectName(text);
  if (named) return named;
  const reference = /\b(?:that (?:project|program|workspace)|(?:project|program|workspace) (?:we |you )?(?:just )?(?:mentioned|discussed)|(?:du an|nhom)(?: do| vua (?:nhac|noi)(?: toi| den)?))\b/u;
  if ((!followUpPattern.test(text) && !reference.test(text)) || allProjectsPattern.test(text)) return undefined;
  // A user's earlier project reference identifies a candidate only. Every read rechecks access.
  return earlierQuestions.slice().reverse().map((turn) => quotedProjectName(normalizeQuestion(turn))).find(Boolean);
}

export function projectNameCandidates<T extends { name: string }>(projects: readonly T[], text: string) {
  const quoted = quotedProjectName(text);
  if (!quoted) return namedProjects(projects, text);
  const name = normalizedWords(quoted);
  const exact = projects.filter((project) => normalizedWords(project.name) === name);
  if (exact.length || name.split(" ").length < 2) return exact;
  return projects.filter((project) => normalizedWords(project.name).startsWith(`${name} `));
}
