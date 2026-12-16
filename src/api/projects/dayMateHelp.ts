import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { dayMateGuides, type DayMateGuide } from "./dayMateGuideCatalog.ts";

const words = (text: string) => normalizeQuestion(text).replace(/[^a-z0-9]+/gu, " ").trim();
const guideIndex = dayMateGuides.map((guide) => ({ guide, terms: guide.terms.map(words) }));
const englishHelpIntent = /\b(?:how (?:do|can|to|should|would|does)|show me how|walk me through|where (?:do|can|is|s|are)|what (?:is|are) (?:an?|the meaning of)|can (?:i|we)|does (?:the app|daymate)|why (?:can|does|is|are|won)|can t (?:find|use|join|connect|see)|not (?:working|showing)|doesn t work|missing|failed)\b/u;
const vietnameseHelpIntent = /\b(?:lam (?:the nao|sao)|nhu the nao|cach|huong dan|chi (?:toi|minh)|o dau|(?:o|tai|trong) (?:man|muc|tab|phan) nao|la gi|tai sao|sao (?:bi|lai|khong)|vi sao|bi loi|loi ket noi|khong (?:thay|hien|vao duoc|dung duoc|hoat dong|dong bo|ket noi)|co the|ho tro|duoc khong|doi sang)\b/u;
const isHelpQuestion = (text: string) => englishHelpIntent.test(text) || vietnameseHelpIntent.test(text);
export const asksHowToUseDayMate = (text: string) => isHelpQuestion(words(text));
const projectQuery = /^(?:who|whom|whose|when|which|how many|ai|khi nao|luc nao|bao gio|bao nhieu)\b|\b(?:called|named|titled|list all|find (?:a |the |my )?(?:task|post|message|file|event|link)|show (?:my|me the|me our) (?:tasks|events|messages)|tuan nay|this week|next week|hom nay|today|overdue|qua han|nguoi phu trach|noi dung (?:tep|tin nhan|bai viet)|(?:tim|liet ke) (?:viec|task|tep|file|bai viet|tin nhan|su kien)|(?:viec|task|tep|file|su kien) (?:ten|mang ten)|(?:event|meeting|task) (?:start|due)|ai (?:phu trach|duoc giao|da gui)|ai lam)\b/u;
const followUp = /^(?:con|va|and|what about|how about)\b/u;
const overviewIntent = /\b(?:daymate|ung dung|app)\b/u;
const overviewQuestion = /\b(?:features|capabilities|tinh nang)\b/u;

function rankGuides(question: string) {
  const normalized = words(question);
  const phrase = ` ${normalized} `;
  return guideIndex.flatMap(({ guide, terms }) => {
    const matches = terms.filter((term) => phrase.includes(` ${term} `));
    const scores = matches.map((term) => term === normalized ? 12 : term.includes(" ") ? 5 + term.split(" ").length : 2);
    const score = Math.max(0, ...scores) + Math.min(2, Math.max(0, matches.length - 1));
    return score ? [{ guide, score }] : [];
  }).sort((left, right) => right.score - left.score);
}

export function findDayMateGuides(question: string) {
  const matchingId = dayMateGuides.find(({ id }) => id === question.toLowerCase().trim());
  if (matchingId) return [matchingId];
  return rankGuides(question).slice(0, 4).map(({ guide }) => guide);
}

export function dayMateHelpSource(guide: DayMateGuide, language: AnswerLanguage): ProjectAnswerSource {
  const { title, steps } = guide[language];
  return { id: guide.id, kind: "help", title, excerpt: steps[0], guideDestination: guide.destination };
}

export function answerFromDayMateGuides(guides: readonly DayMateGuide[], language: AnswerLanguage): ProjectAnswer {
  const answer = guides.map((guide) => {
    const { title, steps } = guide[language];
    return [title, ...steps.map((step, index) => `${index + 1}. ${step}`)].join("\n");
  }).join("\n\n");
  return { answer, generation: "summary", sources: guides.map((guide) => dayMateHelpSource(guide, language)) };
}

export function answerDayMateHelp(question: string, previous: string, language: AnswerLanguage): ProjectAnswer | null {
  const normalized = words(question);
  if (projectQuery.test(normalized)) return null;
  const matches = rankGuides(question);
  const guidedFollowUp = followUp.test(normalized) && isHelpQuestion(words(previous)) && rankGuides(previous).length > 0;
  const asksForOverview = overviewIntent.test(normalized) && overviewQuestion.test(normalized);
  const best = matches[0];
  const explicit = isHelpQuestion(normalized) || guidedFollowUp || asksForOverview;
  if (!explicit && (!best || best.score < 12)) return null;

  const guides = best ? matches.filter(({ score }) => score >= best.score - 1).slice(0, 2).map(({ guide }) => guide) : [];
  const overview = dayMateGuides.find(({ id }) => id === "app-overview");
  if (!guides.length && asksForOverview && overview) guides.push(overview);
  return guides.length ? answerFromDayMateGuides(guides, language) : null;
}
