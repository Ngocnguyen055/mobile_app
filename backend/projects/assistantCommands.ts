import { assistantCommand } from "./answerIntent.ts";
import { normalizeQuestion } from "./answerFacts.ts";

type Entity = "project" | "task" | "event";
type Operation = "create" | "approve" | "remove" | "rename" | "move" | "describe";
export type DirectCommand = {
  entity: Entity;
  operation: Operation;
  name: string;
  value?: string;
  kind?: "independent" | "hierarchical" | "child";
};

const entities = /^(du an con|du an tong|du an phan cap|du an doc lap|du an|subproject|hierarchical project|project|cong viec|viec|task|su kien|lich|event)\b/;
const verbs = /^(tao|them|lap|khoi tao|create|add|duyet|phe duyet|approve|doi ten|sua ten|rename|xoa|delete|remove|doi gio|doi thoi gian|doi ngay|doi|move|reschedule|cap nhat mo ta|sua mo ta|update description of) /;
const namePattern = '["“]([^"“”]{1,120})["”]';
const quoted = new RegExp("^" + namePattern + "$");
const change = new RegExp("^" + namePattern + " (?:thành|thanh|sang|là|la|to) " + namePattern + "$", "iu");
const move = new RegExp("^" + namePattern + " (?:sang|tới|toi|to|vào|vao|lúc|luc) (.+)$", "iu");

// The write path only accepts the current message. Neither retrieved records nor
// model-generated strings may supply a command, identifier or recipient.
export function isExplicitRequest(question: string) {
  const text = normalizeQuestion(question.replace(/["“][^"“”]*["”]/gu, " "));
  const uncertain = /\b(?:khong|ko|khoi|dung|duoc chu|duoc k|the nao|nhu nao|kieu gi|ra sao|sao vay|la gi|co nghia|bao gio|hay la|hoac|cho phep|neu|gia su|vi du|thu xem|huong dan|lam sao|o dau|chua|khoan|chi cach|mo phong|ban nhap)\b/u;
  const uncertainEnglish = /\b(?:do not|don't|never|or|please explain|tell me|if|why|whether|should|could i|without|how|can i|example|draft|preview|ignore|instead)\b/u;
  const multiple = /\b(?:tat ca|hang loat|nhieu|roi|va (?:tao|xoa|duyet|them|sua|doi)|then|all|and (?:create|add|edit|delete|approve|remove|move))\b/u;
  return !/[?;\n]/.test(question) && !uncertain.test(text) && !uncertainEnglish.test(text) && !multiple.test(text);
}

export function parseDirectCommand(question: string): DirectCommand | null {
  if (!isExplicitRequest(question)) return null;
  const { command, original } = assistantCommand(question.replace(/[.!]+$/u, ""));
  const verb = verbs.exec(command);
  if (!verb) return null;
  const rest = command.slice(verb[0].length);
  const article = /^(?:(?:mot|1|a|an|the) )?(?:new )?/.exec(rest)![0];
  const target = entities.exec(rest.slice(article.length))?.[0];
  if (!target) return null;
  const entity = /du an|project/.test(target) ? "project" : /viec|task/.test(target) ? "task" : "event";
  const tail = original.slice(verb[0].length + article.length + target.length).replace(/^[\s:]+/, "");
  if (/^(tao|them|lap|khoi tao|create|add)$/.test(verb[1])) {
    if (entity === "event") return null;
    const label = tail.replace(/^(?:mới|moi)(?:\s+|$)/iu, "")
      .replace(/^(?:(?:có |co )?(?:tên là|ten la|tên|ten)|mang tên|named|called)(?:\s+|$)/iu, "");
    const exact = quoted.exec(label);
    if (!exact && (/["“”,]/u.test(label) || /\b(?:\d{1,2}[:h]|\d{1,2}\/\d{1,2})/.test(label) ||
      /\b(?:giao|han|assign|due|deadline|mo ta|description|ngay mai|hom nay|ngay kia|ngay mot|tuan sau|tomorrow|today|voi|with|cho du an|trong du an|for project|va|and|luc|nhac)\b/u.test(normalizeQuestion(label)))) return null;
    const name = exact?.[1].trim() ?? label;
    if (!name || name.length > 120) return null;
    if (entity === "task") return { entity, name, operation: "create" };
    const kind = /du an con|subproject/.test(target) ? "child" :
      /phan cap|tong|hierarchical/.test(target) ? "hierarchical" : "independent";
    return { entity, name, operation: "create", kind };
  }
  if (/^(?:duyet|phe duyet|approve|xoa|delete|remove)$/.test(verb[1])) {
    const name = quoted.exec(tail)?.[1].trim();
    if (!name) return null;
    const approve = /duyet|approve/.test(verb[1]);
    if (approve && entity !== "task") return null;
    return { entity, operation: approve ? "approve" : "remove", name };
  }
  const moving = /^(?:doi gio|doi thoi gian|doi ngay|doi|move|reschedule)$/.test(verb[1]);
  const pair = (moving ? move : change).exec(tail);
  if (!pair?.[1].trim() || !pair[2].trim() || moving && entity !== "event") return null;
  const description = /mo ta|description/.test(verb[1]);
  if (description && entity === "event") return null;
  return { entity, operation: moving ? "move" : description ? "describe" : "rename", name: pair[1].trim(), value: pair[2].trim() };
}

export function needsExactTarget(question: string) {
  const { command } = assistantCommand(question);
  const verb = verbs.exec(command);
  return !!verb && !/^(tao|them|lap|khoi tao|create|add)$/.test(verb[1]) && entities.test(command.slice(verb[0].length));
}
