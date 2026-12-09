import { User } from "../models.ts";
import { idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import { workloadWeekMs, workloadWeekStart } from "../../shared/projectWorkload.ts";
import type { ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { vietnamDayStart } from "./answerAgenda.ts";
import { normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { loadProjectAnswerRecords } from "./answerRecords.ts";
import { projectContentPattern, rankProjectSources, searchTerms } from "./answerSearch.ts";

export function asksForSharedLink(question: string) {
  return /\b(?:link|url|duong dan|lien ket)\b/u.test(question) &&
    /\b(?:tim|gui|o dau|moi nhat|gan nhat|find|latest|show|sent|shared|where)\b/u.test(question) &&
    !/\b(?:moi du an|moi thanh vien|invite|lien du an|phu thuoc|cross.project|google calendar)\b/u.test(question);
}

function urls(text: string) {
  return [...new Set((text.match(/https?:\/\/[^\s<>"`]+/giu) ?? []).flatMap((raw) => {
    const url = raw.replace(/[),.;!?\]}]+$/gu, "");
    try {
      const parsed = new URL(url);
      return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? [url] : [];
    } catch { return []; }
  }))];
}

export async function answerSharedLinks(access: ProjectAccess, userId: string, language: AnswerLanguage, question: string, now = new Date(),
  criteria?: { channel?: string; authorId?: string; from?: Date; before?: Date; latest?: boolean }) {
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  const keyword = normalizeQuestion(question);
  const channelRef = /\b(?:kenh|channel)\s+(?:["“][^"”]+["”]|[#]?[\p{L}\p{N}_-]+)|#[\p{L}\p{N}_-]+/u.exec(keyword);
  const explicitChannel = !!(criteria?.channel || channelRef);
  const authorName = /\b(?:do|by|from|tu)\s+["“]([^"”]+)["”]|\b(?:do|by)\s+([\p{L} ]+?)\s+(?:gui|chia se|dang|sent|shared)\b/u.exec(keyword);
  let authorId = criteria?.authorId;
  if (authorName && !criteria) {
    const roster = await User.find({ _id: { $in: projectMemberIds(access.project) } }).select("name").lean();
    const matching = roster.filter((person) => normalizeQuestion(person.name) === (authorName[1] ?? authorName[2]).trim());
    if (matching.length !== 1) return {
      generation: "conversation" as const, sources: [], answer: t(
        "Mình chưa xác định được người gửi trong dự án này. Hãy cho mình tên đầy đủ và kênh nếu có.",
        "I could not identify a unique sender in this project. Please provide the full name and channel if known.",
      ),
    };
    authorId = idOf(matching[0]._id);
  }
  const date = criteria ? null : /\b(today|hom nay)\b/u.test(keyword) ? [vietnamDayStart(+now), vietnamDayStart(+now) + 86_400_000]
    : /\b(this week|tuan nay)\b/u.test(keyword) ? [workloadWeekStart(+now), workloadWeekStart(+now) + workloadWeekMs] : null;
  const topic = criteria ? keyword : keyword.replace(authorName?.[0] ?? /$^/u, "").replace(channelRef?.[0] ?? /$^/u, " ")
    .replace(/\b(?:duong dan|lien ket|url|chia se|da gui|gui|sent|shared|this week|today|tuan nay|hom nay|o dau)\b/gu, " ");
  const records = await loadProjectAnswerRecords(access, userId, language, {
    keyword, taskFilter: explicitChannel || authorId || date || criteria?.from || criteria?.before ? null : {},
    eventFilter: null, searchConversations: true, linksOnly: true, authorId,
    conversationKind: explicitChannel ? "message" : undefined,
    channel: criteria?.channel,
    authoredAfter: criteria?.from ?? (date ? new Date(date[0]) : undefined),
    authoredBefore: criteria?.before ?? (date ? new Date(date[1]) : undefined),
    contentPattern: projectContentPattern(topic),
  });
  const sourceById = new Map(records.records.map((source) => [source.id, source]));
  const postById = new Map(records.posts.map((post) => [idOf(post._id), post]));
  const candidates = new Map<ProjectAnswerSource, number>();
  const add = (id: string, text: string, timestamp: number, context = "") => {
    const source = sourceById.get(id);
    if (!source) return;
    for (const url of urls(text)) candidates.set({ ...source, url,
      title: source.kind === "message" ? `${source.title} · ${new URL(url).hostname}` : source.title,
      excerpt: [context, text].filter(Boolean).join(" ").slice(0, 700) }, timestamp || 0);
  };
  for (const message of records.messages) add(idOf(message._id), message.body, message.timestamp);
  for (const post of records.posts) {
    if (authorId && idOf(post.author) !== authorId || date && !(+post.createdAt >= date[0] && +post.createdAt < date[1]) ||
      criteria?.from && post.createdAt < criteria.from || criteria?.before && post.createdAt >= criteria.before) continue;
    add(idOf(post._id), post.body, Number(post.createdAt));
  }
  for (const comment of records.comments) {
    const parent = postById.get(idOf(comment.post));
    if (parent) add(idOf(parent._id), comment.body, Number(comment.createdAt), parent.title);
  }
  for (const task of records.tasks) add(idOf(task._id), [task.title, task.description, task.submission].filter(Boolean).join(" "), Number(task.updatedAt));
  const latest = criteria?.latest ?? /\b(latest|newest|moi nhat|gan nhat)\b/u.test(keyword);
  const ranked = rankProjectSources([...candidates.keys()], topic, { includeUnmatched: !searchTerms(topic).length });
  const deduped = [...new Map((latest ? [...ranked].sort((a, b) => candidates.get(b)! - candidates.get(a)!) : ranked)
    .map((source) => [source.url, source] as const).reverse()).values()].reverse();
  const sources = deduped.slice(0, latest ? 1 : 6);
  return {
    generation: "summary" as const, sources,
    answer: sources.length ? [
      t("Liên kết tìm được trong dự án", "Links found in the project"),
      ...sources.map((source, index) => `• ${source.title} · ${source.url} [${index + 1}]`),
    ].join("\n") : t("Không tìm thấy URL phù hợp trong các nội dung dự án đã tra. Bạn có thể bổ sung tên tài liệu hoặc kênh nơi link được gửi.",
      "I found no matching URL in the project content searched. Try adding the document name or the channel where it was shared."),
  };
}
