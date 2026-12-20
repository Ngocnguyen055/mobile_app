import { normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import type { AssistantLevel } from "../../shared/assistantAccess.ts";
import { chatProvider } from "./assistantProvider.ts";

const greeting = /^(hi(?: there)?|hey(?: there)?|hello(?: there)?|good (?:morning|afternoon|evening)|(?:xin )?ch[aà]o(?: b[aạ]n)?|alo)(?=$|[\s,.!?:;—])/iu;
const introduction = /^(my name is|call me|i am|i['’]?m|(?:t[oô]i|m[iì]nh|em|t[ớo]) (?:t[eê]n )?l[aà])\s+/iu;
const thanksOpening = /^(?:thanks(?: a lot)?|thank you|c[aả]m [oơ]n(?: b[aạ]n)?)[,.!?;]+\s*/iu;
export const assistantNamePattern = /^\p{L}[\p{L}\p{M}'’.-]*(?: \p{L}[\p{L}\p{M}'’.-]*){0,4}$/u;
const smallTalk = {
  identity: /^(?:who are you|what(?:'s| is) your name|what should i call you|what are you(?: called)?|(?:can|could|would) you (?:please )?tell me (?:your name|what your name is|who you are)|and you|what about you|con ban|are you (?:an? (?:ai|bot|assistant)|chatgpt)|(?:ban|cau|em|may) (?:la ai|(?:co )?ten (?:la )?gi|duoc goi la gi)|ten (?:cua )?ban (?:la )?gi|(?:cho (?:minh|toi)|(?:minh|toi) muon) biet ten (?:cua )?ban)$/u,
  capabilities: /^(?:(?:what (?:else )?can you (?:do(?: for me)?|help(?: me)?(?: with)?)|how can you help(?: me)?|can you help(?: me)?|how (?:does this work|do i use (?:you|this))|(?:ban )?(?:co the )?lam (?:duoc )?gi|(?:ban )?(?:co the )?giup (?:minh |toi )?(?:duoc )?gi|(?:minh|toi) (?:co the )?hoi (?:ban )?(?:duoc )?gi|ban (?:co the )?giup (?:minh|toi)(?: duoc)?(?: khong)?)\b)$/u,
  recall: /^(?:what(?:'s| is) my name|do you (?:still )?(?:know|remember) my name|what did i say my name was|(?:ban )?(?:co )?(?:con )?(?:nho|biet) (?:ten (?:cua )?(?:minh|toi|em)|(?:minh|toi|em) ten (?:la )?gi)(?: khong)?|(?:minh|toi|em) ten (?:la )?gi)$/u,
  forget: /^(?:forget my name|stop using my name|(?:hay )?quen ten (?:minh|toi)(?: di)?|dung goi (?:ten )?(?:minh|toi) nua)$/u,
  wellbeing: /^(?:how are you(?: doing)?|how(?:'s| is) it going|what(?:'s| is) up|ban (?:co )?khoe(?: khong)?|ban the nao)$/u,
  thanks: /^(?:thanks(?: a lot| for your help)?|thank you(?: so much| very much)?|thx|(?:cam on|cam on ban)(?: nhieu(?: lam)?| nhe)?|nice to meet you(?: too)?|rat vui (?:duoc )?(?:gap ban|lam quen))$/u,
  farewell: /^(?:bye(?: bye)?|goodbye|see you(?: later)?|tam biet(?: ban)?|hen gap lai)$/u,
  acknowledgement: /^(?:ok(?:ay)?(?: roi)?|got it|understood|sounds good|minh hieu roi|toi hieu roi|duoc roi)$/u,
  languages: /^(?:what languages (?:can|do) you speak|(?:can|do) you speak (?:english|vietnamese)|(?:ban )?(?:co the |co )?noi (?:duoc )?tieng (?:viet|anh)(?: duoc)?(?: khong)?|ban (?:noi|ho tro) (?:duoc )?ngon ngu (?:nao|gi))$/u,
  chat: /^(?:(?:can|could) (?:we (?:chat|talk)|you (?:chat|talk) (?:with|to) me)|(?:ban )?(?:co the )?(?:noi chuyen|tro chuyen) voi (?:minh|toi)(?: duoc)?(?: khong)?|(?:minh|toi) muon (?:noi chuyen|tro chuyen)(?: voi ban)?)$/u,
  tired: /^(?:(?:i am|i'm|im|i feel) (?:very |so )?(?:tired|overwhelmed|stressed)(?: today)?|(?:minh|toi) (?:dang |thay )?(?:met|qua tai|cang thang)(?: qua)?)$/u,
} as const;

const languageFromText = (message: string, fallback: AnswerLanguage): AnswerLanguage => {
  const prose = message.replace(/["“][^"”]+["”]/gu, " ");
  const text = normalizeQuestion(prose);
  if (/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/iu.test(prose) ||
    /\b(du an|chao ban|cam on|minh la|toi ten|ban ten|ten cua|ten la gi|co the|giup (?:toi|minh)|khi nao|ai phu trach|cong viec|bao nhieu|duoc tao|tuan nay|hay viet|lam sao|lam the nao|nhu the nao|huong dan|o dau|tai sao|dong bo)\b/u.test(text)) return "vi";
  if (/\b(hi|hello|hey|thanks|bye|my name|i am|i'?m|what|who|when|which|where|how|can you|please|show|find|help me|summarize|project|explain|write)\b/u.test(text)) return "en";
  return fallback;
};

const trimOpening = (text: string) => text.replace(/^[\s,.!?:;—]+|[\s,.!?:;—]+$/gu, "");
const socialPhrase = (message: string) => normalizeQuestion(message).replace(/[^\p{L}\p{N}'\s]+/gu, " ").replace(/\s+/gu, " ").trim()
  .replace(/^(?:please|cho minh hoi|cho toi hoi) |(?: (?:please|vay|the|nhi|nhe|nha|a|oi|di|daymate|tro ly))+$/gu, "");

function opening(message: string) {
  const original = message.normalize("NFC").trim();
  const hello = greeting.exec(original);
  let question = hello ? trimOpening(original.slice(hello[0].length)) : original;
  const intro = introduction.exec(question);
  let name: string | undefined;
  if (intro) {
    const rest = question.slice(intro[0].length);
    const boundary = rest.search(/[,!.?;\n]|\s(?=(?:can you|could you|please|what|who|when|how|help me|cho (?:minh|mình|tôi)|bạn có thể|ai phụ trách)\b)/iu);
    const candidate = (boundary < 0 ? rest : rest.slice(0, boundary)).trim().replace(/\s+/gu, " ");
    const weak = /^(?:i am|i['’]?m|(?:t[oô]i|m[iì]nh|em|t[ớo]) l[aà])$/iu.test(intro[1]);
    const description = /\b(?:a|an|the|working|looking|trying|good|fine|great|ready|new|happy|sad|late|here|not|just|so|from|interested|testing|using|learning|stuck|tired|stressed|overwhelmed|need|want|thinking|member|manager|developer|dang|muon|can|nguoi|thanh vien|nhan vien|vui|met|muon biet)\b/u.test(normalizeQuestion(candidate));
    const uncertain = question.endsWith("?") && boundary === rest.length - 1;
    const plausibleName = !weak || (/^\p{Lu}/u.test(candidate) && !description && !uncertain);
    if (candidate.length <= 48 && assistantNamePattern.test(candidate) && plausibleName) {
      name = candidate;
      question = trimOpening(boundary < 0 ? "" : rest.slice(boundary));
    }
  }
  if (hello && (!/\p{L}|\p{N}/u.test(question) || /^(?:daymate(?: assistant)?|(?:tr[oợ] )?l[yý])$/iu.test(question))) question = "";
  const remainingAfterThanks = question.replace(thanksOpening, "").trim();
  if (remainingAfterThanks) question = remainingAfterThanks;
  return { question: question || "", name, greeted: !!hello };
}

function socialIntent(message: string) {
  const phrase = socialPhrase(message).replace(/\bu\b/gu, "you").replace(/^what are you$/, "who are you");
  if (/^(?:(?:ban|daymate|tro ly|app) (?:hien |hien tai )?(?:dang )?(?:su dung|dung|chay) (?:model|mo hinh)(?: ai)? (?:nao|gi)|(?:which|what) (?:ai )?model (?:are you(?: using| running)?|do you use|does daymate use))$/u.test(phrase))
    return "model";
  if (/^(?:(?:ban|tro ly) (?:dang )?(?:co quyen (?:gi|nao)|o muc (?:quyen )?(?:may|nao)|duoc phep lam gi|doc duoc (?:nhung )?du lieu nao)|what (?:can you (?:see|access|read)|(?:access|permissions) do you have))$/u.test(phrase))
    return "capabilities";
  if (/^(?:what can i do(?: here| in (?:the app|this app))?|(?:minh|toi|em) co the lam (?:duoc )?gi(?: o day)?)$/u.test(phrase))
    return "appActions";
  return (Object.keys(smallTalk) as Array<keyof typeof smallTalk>).find((intent) => smallTalk[intent].test(phrase));
}

export function prepareAssistantTurn(message: string, fallback: AnswerLanguage, history: string[], level: AssistantLevel, preferredName?: string) {
  const current = opening(message);
  const recent = history.map(opening);
  const language = languageFromText(current.question || message, fallback);
  const previousIntroduction = [...recent].reverse().find((entry) => entry.name || socialIntent(entry.question) === "forget");
  const name = current.name ?? preferredName ?? previousIntroduction?.name;
  const intent = socialIntent(current.question);
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const capabilities = {
    guide: t("Mức 1 · Mình có thể hướng dẫn bạn dùng DayMate. Mình không đọc dữ liệu công việc hay gửi câu hỏi ra ngoài.",
      "Level 1 · I can explain how to use DayMate. I don’t read your work data or send questions to an AI service."),
    read: t("Mức 2 · Mình có thể tra lịch, công việc và tiến độ dự án bạn được xem. Mức này chỉ cho phép tra cứu.",
      "Level 2 · I can help you check progress, tasks and events you have access to. I can’t make changes."),
    confirm: t("Mức 3 · Mình có thể soạn lịch và công việc. Khi bật Thực hiện ngay, mình còn có thể tạo dự án, duyệt việc, đổi tên, sửa mô tả, dời lịch và xóa trong phạm vi quyền của bạn. Hãy chọn dự án và ghi đúng tên trong ngoặc kép khi duyệt, sửa hoặc xóa.",
      "Level 3 · I can help you check progress, look up tasks and draft events or tasks. With immediate actions enabled I can also create projects, approve tasks, rename items, edit descriptions, reschedule events and delete within your permissions. Select the project and quote exact names for approvals, edits and deletions."),
  }[level];
  const identity = t("Mình là trợ lý DayMate. ", "I’m the DayMate assistant. ") + capabilities;
  const provider = intent === "model" ? chatProvider() : null;
  const greetingLine = name ? t(`Chào ${name}!`, `Hi, ${name}!`) : t("Chào bạn!", "Hi!");
  const responses = {
    identity,
    model: (provider?.key
      ? t("DayMate được cấu hình dùng ", "DayMate is configured to use ") + provider.model +
        (provider.name === "groq" ? " (Groq)." : " (DeepSeek).")
      : t("Máy chủ chưa cấu hình Groq hoặc DeepSeek.", "This server has no configured Groq or DeepSeek connection.")) +
      t(" Câu trả lời này do DayMate cung cấp trực tiếp.", " DayMate answered this question directly.") + "\n\n" + capabilities,
    appActions: t(
      "Bạn có thể lên lịch ở Lịch, xem việc được giao ở Việc của tôi, hoặc quản lý công việc và trao đổi trong Dự án. Bạn muốn bắt đầu từ đâu?",
      "Start in Calendar to plan your time, My tasks to see your assignments, or Projects to manage team work. Which would you like to do?",
    ),
    capabilities,
    recall: name
      ? t(`Bạn muốn mình gọi bạn là ${name}.`, `You told me to call you ${name}.`)
      : t("Mình chưa biết bạn muốn được gọi là gì. Mình nên gọi bạn thế nào?", "I don’t have a name for you in this chat yet. What should I call you?"),
    forget: t("Được, mình sẽ thôi dùng tên đó trong cuộc trò chuyện này.", "Got it. I’ll stop using that name in this chat."),
    wellbeing: t("Mình sẵn sàng giúp bạn. Hôm nay bạn muốn xem gì trong dự án?", "I’m ready to help. What are you working on today?"),
    thanks: t("Rất vui được giúp bạn!", "Happy to help!"),
    farewell: t("Hẹn gặp lại!", "See you later!"),
    acknowledgement: t("Được nhé. Cứ hỏi mình nếu bạn muốn xem thêm.", "Sounds good. I’m here if you need anything else."),
    languages: t("Mình có thể trò chuyện bằng tiếng Việt và tiếng Anh. Bạn cứ dùng ngôn ngữ nào thấy thoải mái nhé.", "I can chat in Vietnamese and English. Use whichever you’re comfortable with."),
    chat: t("Được chứ. Bạn muốn nói chuyện về điều gì?", "Of course. What would you like to talk about?"),
    tired: t("Nghe như hôm nay khá nhiều việc. Nếu muốn, bạn kể mình nghe điều gì đang khiến bạn vướng nhất, rồi mình cùng chia nhỏ để dễ bắt đầu.", "That sounds like a lot to carry today. If you’d like, tell me what feels like the biggest hurdle, and we can break it into smaller steps."),
  };
  const remaining = current.question;
  const casualAnswer = intent ? responses[intent] : !remaining && (name || current.greeted)
    ? `${greetingLine} ${t("Mình là trợ lý DayMate. Hôm nay mình giúp gì được cho bạn?", "I’m the DayMate assistant. How can I help today?")}` : undefined;
  return {
    language,
    question: remaining || message,
    history: recent.map((entry) => entry.question).filter((text) => text && !socialIntent(text)).slice(-3),
    preferredName: intent === "forget" ? null : name,
    greeting: !casualAnswer && (current.greeted || current.name) ? greetingLine : "",
    casualAnswer,
  };
}

export function asksForWritingHelp(question: string) {
  const text = normalizeQuestion(question);
  const writing = /\b(?:draft|write|compose|rewrite|viet|soan|viet lai)\b/u.test(text);
  const content = /\b(?:message|email|reminder|announcement|agenda|tin nhan|thong bao|loi nhac|loi chao|loi moi|thu moi|chuong trinh hop)\b/u.test(text);
  const projectFacts = /\b(?:based on|using (?:the|our) (?:tasks|files|chat|data|schedule)|according to|tien do hien tai|dua (?:tren|vao)|theo (?:noi dung|du lieu)|da thoa thuan|lan truoc)\b/u.test(text);
  return writing && content && !projectFacts;
}
