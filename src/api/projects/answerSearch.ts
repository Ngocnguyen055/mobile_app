import type { ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { normalizeQuestion } from "./answerFacts.ts";

const stopwords = new Set(
  ("toi ban cho cua co nao nhung cac task viec file tep tai lieu tim giup hay vui long khi voi tu trong du an nhat moi link gi khong dang bi cong " +
    "a an the is are was were what which who where how do does did can could would please me my you our us your this " +
    "that these those it its in on at by of to for from with and or about project tasks files documents attachments " +
    "find show tell list get latest newest any due when deadline deadlines han bao gio luc does scheduled cua tui").split(" "),
);

const equivalentTerms = [
  ["quote", "quotation", "estimate", "bao gia"],
  ["agreement", "contract", "hop dong"],
  ["design", "thiet ke"],
  ["meeting", "cuoc hop", "buoi hop"],
  ["minutes", "notes", "bien ban", "ghi chu"],
  ["decision", "quyet dinh", "thong nhat"],
  ["handover", "deliverable", "ban giao"],
  ["launch", "release", "ra mat", "phat hanh"],
  ["pending", "in progress", "dang lam", "chua xong"],
  ["done", "completed", "hoan thanh", "da xong"],
  ["review", "approval", "cho duyet", "phe duyet"],
];

const words = (text: string) => text.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
const padded = (text: string) => ` ${words(normalizeQuestion(text)).join(" ")} `;
const contains = (text: string, term: string) => text.includes(` ${term} `);
const equivalentsFor = (query: string) => equivalentTerms.filter((entries) => entries.some((entry) => contains(padded(query), entry))).flat();

export function searchTerms(search: string) {
  const normalized = normalizeQuestion(search);
  return [...new Set(words(normalized))].filter((term) => !stopwords.has(term));
}

const vietnameseLetters: Record<string, string> = {
  a: "aàáảãạăằắẳẵặâầấẩẫậ", d: "dđ", e: "eèéẻẽẹêềếểễệ", i: "iìíỉĩị",
  o: "oòóỏõọôồốổỗộơờớởỡợ", u: "uùúủũụưừứửữự", y: "yỳýỷỹỵ",
};

export function projectContentPattern(query: string) {
  const terms = [...new Set([...equivalentsFor(query), ...searchTerms(query)])].filter((term) => term.length >= 3).slice(0, 14);
  if (!terms.length) return undefined;
  const patterns = terms.map((term) => [...term].map((letter) =>
    letter === " " ? "[ _.-]+" : vietnameseLetters[letter] ? `[${vietnameseLetters[letter]}]` : letter,
  ).join(""));
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${patterns.join("|")})(?:$|[^\\p{L}\\p{N}])`, "iu");
}

export function rankProjectSources(
  records: ProjectAnswerSource[], query: string,
  options: { file?: boolean; includeUnmatched?: boolean; alternate?: string } = {},
) {
  const terms = searchTerms(query);
  const alternate = options.alternate ? searchTerms(options.alternate) : [];
  const equivalents = equivalentsFor(query);
  const quotedNames = [...normalizeQuestion(query).matchAll(/["“]([^"”]+)["”]/g)].map(([, part]) => words(part).join(" ")).filter(Boolean);
  const ranked = records.map((source, index) => {
    const title = padded(source.title);
    const excerpt = padded(source.excerpt);
    const wordScore = (term: string) => contains(title, term) ? 4 : contains(excerpt, term) ? 1.5 : 0;
    const match = terms.reduce((sum, term) => sum + wordScore(term), 0);
    const expanded = Math.max(0, ...equivalents.map(wordScore));
    const translated = alternate.reduce((sum, term) => sum + wordScore(term), 0);
    const exact = quotedNames.some((name) => contains(title, name)) ? 9 : 0;
    const score = match + expanded * 1.5 + translated + exact;
    const isFile = source.kind === "file" || (source.kind === "message" && source.title.includes(" · #"));
    const matches = score > 0 || options.includeUnmatched || (options.file && isFile && !terms.length);
    return { source, index, score: matches ? score + (options.file && isFile ? 3 : 0) : -1 };
  });
  return ranked.filter((row) => row.score >= 0).sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 8).map((row) => row.source);
}
