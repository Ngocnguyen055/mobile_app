import { normalizeQuestion } from "./answerFacts.ts";

const DAY = 86_400_000;
export const vnDate = (time: number) => new Date(time + 7 * 3_600_000).toISOString().slice(0, 10);
const pad = (value: number) => String(value).padStart(2, "0");
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const vietnameseDays = ["thu hai", "thu ba", "thu tu", "thu nam", "thu sau", "thu bay", "chu nhat"];
const numbers = ["khong", "mot", "hai", "ba", "bon", "nam", "sau", "bay", "tam", "chin", "muoi", "muoi mot", "muoi hai"];

// Keep “tối” distinct from the pronoun “tôi”, and “mốt” from the number “một”.
function timeText(input: string) {
  return normalizeQuestion(input.normalize("NFC")
    .replace(/["“][^"”]+["”]/gu, " ")
    .replace(/(?<!\p{L})tôi(?!\p{L})/giu, "minh")
    .replace(/(?<!\p{L})tối(?!\p{L})/giu, "evening")
    .replace(/(?<!\p{L})tới(?=\s+(?:lúc\s+)?\d)/giu, "den")
    .replace(/(?<!\p{L})mốt(?!\p{L})/giu, "ngày kia"))
    .replace(/\b(?:voi|cung|chi|ban|anh) mai\b/g, "person")
    .replace(/\btieng\b/g, "gio")
    .replace(/\bngay ngay kia\b/g, "ngay kia");
}

function readDay(text: string, now: Date) {
  const today = vnDate(+now);
  const date = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(text);
  if (date) return (date[3] || today.slice(0, 4)) + "-" + date[2].padStart(2, "0") + "-" + date[1].padStart(2, "0");
  if (/\b(?:ngay kia|day after tomorrow)\b/.test(text)) return vnDate(+now + 2 * DAY);
  if (/\b(?:mai|tomorrow)\b/.test(text)) return vnDate(+now + DAY);
  if (/\b(?:hom nay|today|(?:sang|trua|chieu|evening|toi) nay|tonight)\b/.test(text)) return today;
  const match = /\b(thu (?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.exec(text);
  if (!match) return null;
  const day = match[1];
  const target = /\d$/.test(day) ? Number(day.at(-1)) - 2 : Math.max(vietnameseDays.indexOf(day), weekdays.indexOf(day));
  const weekday = (new Date(today).getUTCDay() + 6) % 7;
  const delta = target - weekday;
  const shift = /\b(?:tuan sau|tuan toi|next week)\b/.test(text) ? delta + 7
    : /\b(?:tuan nay|this week)\b/.test(text) ? delta : (delta + 7) % 7;
  return vnDate(+now + shift * DAY);
}

const hourWords = /\b(muoi mot|muoi hai|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)(?= (?:gio|ruoi|chieu|sang|trua|evening|phut|den)\b)/g;
const lengthPattern = /\b(?:trong(?: vong)?|keo dai|for|lasting)\s+(?:(nua gio|half an hour)|(\d+)\s*(phut|min(?:ute)?s?|h(?:our)?s?|gio)(?:\s*(ruoi|and a half|(\d{1,2})\s*(?:phut|min(?:ute)?s?)?))?)\b/;
const reminderPattern = /\b(?:nhac(?: (?:toi|minh))?(?: truoc)?|remind(?: me)?(?: before)?)\s*(\d+)\s*(phut|min(?:ute)?s?|gio|h(?:our)?s?|ngay|days?)\b/;
const clock = /(?<![\w/:])(\d{1,2})(?:\s*(?::\s*(\d{1,2})|(?:h|gio)(?:\s*(\d{1,2})(?:\s*phut)?)?))?(?:\s*(ruoi))?(?:\s*(am|pm|sang|chieu|trua|evening|toi|morning|afternoon))?\b/g;
const rangeJoin = /^(?:(?:cho )?(?:den|toi|to|until|till)(?: luc)?|[-–—])$/;
type Clock = { hour: number; minutes: number; period?: string; start: number; end: number };

function toMinutes(value: Clock, implied?: string) {
  let { hour } = value;
  const { minutes, period } = value;
  if (hour > 23 || minutes > 59 || (period === "am" || period === "pm") && (hour < 1 || hour > 12)) return NaN;
  const part = period || (hour <= 12 ? implied : undefined);
  if (part && ["pm", "chieu", "trua", "evening", "toi", "afternoon"].includes(part)) {
    if (hour < 12 && !(part === "trua" && hour >= 10)) hour += 12;
  } else if (part && ["am", "sang", "morning"].includes(part)) {
    if (hour > 12 && period) return NaN;
    if (hour === 12) hour = 0;
  }
  return hour * 60 + minutes;
}

function readClocks(text: string) {
  const result: Clock[] = [];
  for (const match of text.matchAll(clock)) {
    const start = match.index;
    const before = text.slice(0, start).trimEnd();
    const end = start + match[0].length;
    const after = text.slice(end).trimStart();
    // “tới” between two clocks is a separator, not a PM marker.
    const separator = match[5] === "toi" && /^\d/.test(after);
    const last = result.at(-1);
    const bare = match[0] === match[1];
    if (bare && /^(?:cai |buoi |cuoc )?(?:lich|su kien|hen|hop|phut|ngay)\b/.test(after)) continue;
    if (bare && !/\b(?:luc|tu|vao|at|from|den|toi|to|until|till)$/.test(before) &&
        !/^(?:den\b|toi\b|to\b|until\b|[-–—])/.test(after) && !(last && rangeJoin.test(text.slice(last.end, start).trim()))) continue;
    const minutes = match[2] ?? match[3];
    result.push({ hour: Number(match[1]), minutes: match[4] ? (minutes ? NaN : 30) : Number(minutes ?? 0),
      period: separator ? undefined : match[5], start, end: separator ? end - 3 : end });
  }
  return result;
}

export function calendarTime(input: string, now: Date) {
  const raw = timeText(input);
  const overnight = /\b(?:evening nay|tonight|hom nay)\b.*\b(?:sang mai|tomorrow morning)\b/.test(raw) && !/\b(?:ngay kia|\d+\/\d+)\b/.test(raw);
  const day = overnight ? vnDate(+now) : readDay(raw, now);
  const source = overnight ? raw.replace(/\bevening nay\b/, "evening").replace(/\bhom nay\b/, " ") : raw;
  const text = source.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b|\bthu (?:[2-7]|hai|ba|tu|nam|sau|bay)\b/g, " ")
    .replace(hourWords, word => String(numbers.indexOf(word)))
    .replace(/\b(?:giua trua|noon)\b/g, "12:00").replace(/\b(?:nua dem|midnight)\b/g, "00:00");
  const reminder = reminderPattern.exec(text);
  const offset = reminder ? Number(reminder[1]) * (/^(?:phut|min)/.test(reminder[2]) ? 1 : /^(?:gio|h)/.test(reminder[2]) ? 60 : 1440) : null;
  const length = lengthPattern.exec(text);
  const duration = !length ? null : length[1] ? 30 : /^(?:phut|min)/.test(length[3]) ? Number(length[2])
    : Number(length[2]) * 60 + (length[4] ? Number(length[5] ?? 30) : 0);
  const rest = text.replace(reminderPattern, " ").replace(lengthPattern, " ");
  const [first, second, extra] = readClocks(rest);
  const part = /\b(sang|trua|chieu|evening|afternoon|morning|tonight|toi nay)\b/.exec(rest)?.[1];
  const period = part === "tonight" || part === "toi nay" ? "evening" : part;
  let start = first ? toMinutes(first, second?.period || period) : NaN;
  let finish = second && toMinutes(second, first.period || period);
  // A shared PM suffix applies to both endpoints except across noon, e.g. 11–1pm.
  if (second && finish !== undefined && finish <= start && !first.period && first.hour >= 8 &&
      first.hour < 12 && start >= 12 * 60 && finish >= 12 * 60 && finish < 16 * 60) start -= 12 * 60;
  if (second && finish !== undefined && !second.period && !period && first.hour >= 12 &&
      second.hour > 0 && second.hour < 12 && finish + 720 > start) finish += 720;
  if (finish !== undefined && (overnight || /\b(?:hom sau|ngay hom sau|next day)\b/.test(raw))) finish += 1440;
  const gap = finish === undefined ? duration : finish - start;
  const incomplete = first && !second && /^(?:(?:cho )?(?:den|toi|until|to|till)\b|[-–—])/.test(rest.slice(first.end).trim());
  const dates = [/\b(?:ngay kia|day after tomorrow)\b/, /\b(?:mai|tomorrow)\b/, /\b(?:hom nay|today|(?:sang|trua|chieu|evening|toi) nay|tonight)\b/, /\b\d{1,2}\/\d{1,2}\b/];
  const malformed = (!overnight && dates.filter(pattern => pattern.test(raw)).length > 1) ||
    /\b\d{1,2}:\d{1,2}:|\b\d{1,2}\s*(?:gio|h)?\s*kem\b|\b(?:hoac|or)\b/.test(rest) ||
    [...raw.matchAll(/\b\d{1,2}\/\d{1,2}\b/g)].length > 1;
  const invalid = !!((length?.[5] && Number(length[5]) >= 60) || (overnight && !second) || extra || incomplete || malformed || (first && !Number.isFinite(start)) ||
    (second && (!rangeJoin.test(rest.slice(first.end, second.start).trim()) || !Number.isFinite(finish) ||
      (duration !== null && duration !== gap))) || (gap !== null && (gap <= 0 || gap > 1440)));
  return { day, time: Number.isFinite(start) ? pad(Math.floor(start / 60)) + ":" + pad(start % 60) : null,
    duration: gap, offset, invalid };
}
