import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import type { DayMateGuideDestination, ProjectAnswer } from "../../shared/projectAnswers.ts";
import { idOf, type ProjectAccess } from "../projectAccess.ts";
import { normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { projectAssistantTools } from "./answerTools.ts";
import { readAssistantAccount } from "./groundedAccount.ts";
import { projectInsight, type insightTopics } from "./assistantInsights.ts";
import { ProjectActivity } from "./trackingModels.ts";
import { accessHint } from "./assistantAccess.ts";
import { assistantCommand } from "./answerIntent.ts";

const destinations: [RegExp, DayMateGuideDestination][] = [
  [/^(?:lich|calendar)$/, { area: "app", view: "calendar" }],
  [/^(?:viec cua toi|my tasks)$/, { area: "app", view: "myTasks" }],
  [/^(?:thong bao|inbox|notifications)$/, { area: "app", view: "notifications" }],
  [/^(?:du an|projects)$/, { area: "app", view: "projects" }],
  [/^(?:tin nhan|messages)$/, { area: "app", view: "messages" }],
  [/^(?:cai dat|settings)$/, { area: "account", page: "settings" }],
  [/^(?:google calendar|ket noi lich|integrations)$/, { area: "account", page: "integrations" }],
  [/^(?:loi nhac|reminders)$/, { area: "account", page: "reminders" }],
  [/^(?:thanh vien|members)$/, { area: "project", tab: "members" }],
  [/^(?:thao luan|discussions?)$/, { area: "project", tab: "discussion" }],
  [/^(?:tep|tai lieu|documents|files)$/, { area: "project", tab: "documents" }],
  [/^(?:tien do|progress)$/, { area: "project", tab: "progress" }],
  [/^(?:chat|kenh chat)$/, { area: "project", tab: "chat" }],
  [/^(?:cong viec|tasks)$/, { area: "project", tab: "tasks" }],
  [/^(?:nhat ky hoat dong|project activity)$/, { area: "project", tab: "activity" }],
];
const shortcuts = new Map<string, typeof insightTopics[number]>([
  ["viec nao co rui ro tre ban giao", "risks"], ["which tasks are at risk", "risks"],
  ["ai qua tai tuan nay", "capacity"], ["who is overloaded this week", "capacity"],
  ["gio thuc te so voi uoc tinh", "time"], ["actual hours vs estimates", "time"],
  ["gan day co gi thay doi", "activity"], ["what changed recently", "activity"],
]);

export async function directAssistantAction(question: string, language: AnswerLanguage, user: string,
  access: ProjectAccess | null, googleEnabled: boolean, allowDrafts = true): Promise<ProjectAnswer | null> {
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  const reply = (answer: string): ProjectAnswer => ({ generation: "conversation", sources: [], answer });
  const needsProject = () => reply(t("Chọn dự án ở đầu cuộc trò chuyện rồi hỏi lại.", "Choose a project above and ask again."));
  const text = normalizeQuestion(question).replace(/[?!.]+$/g, "").trim();
  const { command, original } = assistantCommand(question.replace(/[?!.]+$/g, ""));
  if (/^(?:(?:tao|them|lap|khoi tao) (?:giup (?:toi|minh) )?(?:(?:1|mot) )?du an|(?:create|start|add) (?:(?:a|the) )?(?:new )?(?:sub)?project)\b/.test(command))
    return { ...reply(t("Mình chưa thể tạo dự án từ yêu cầu này. Ở mức 3, bật Thực hiện ngay rồi gửi lệnh như Tạo dự án “Hội sách”.",
      "I can’t create that project here. Enable immediate actions at level 3, then try Create project “Book fair”.")),
      sources: [{ kind: "help", id: "open-projects", title: t("Dự án", "Projects"), excerpt: "", guideDestination: { area: "app", view: "projects" } }] };
  if (/^(?:(?:phe )?duyet|tu choi|approve|reject) (?:(?:the|this|my|all|giup toi|giup minh|tat ca|cac) )*(?:cong viec|viec|tasks?)\b/.test(command))
    return reply(t("Mình chưa thể xử lý yêu cầu này. Để duyệt, bật Thực hiện ngay ở mức 3, chọn dự án rồi gửi Duyệt việc “Tên việc”. Để từ chối, mở Công việc.",
      "Enable immediate actions at level 3 and select a project to approve a task by its exact quoted title. Open Tasks to reject it."));
  if (/^(?:xoa|huy|doi|sua|doi ten|delete|cancel|edit|reschedule|remove|rename) (?:(?:the|my|all|tat ca|cac) )?(?:lich|su kien|cuoc hop|du an|cong viec|viec|tasks?|projects?|events?|meetings?|thanh vien|members?)\b/.test(command))
    return reply(t("Mình chưa thể thực hiện lệnh này. Hãy kiểm tra Thực hiện ngay ở mức 3 và ghi đúng tên trong ngoặc kép. Bạn có thể yêu cầu “Mở lịch” hoặc “Mở công việc” để kiểm tra và chỉnh trực tiếp.",
      "Check immediate actions at level 3 and quote the exact name. Ask me to open Calendar or Tasks to review and edit them yourself."));
  const shortcut = shortcuts.get(text);
  if (shortcut && access) return projectInsight(access, shortcut, language, new Date());
  const target = /^(?:mo|di den|dua (?:minh|toi) den|open|go to) (.+)$/.exec(text)?.[1];
  const dest = target && destinations.find(([pattern]) => pattern.test(target))?.[1];
  if (dest) {
    if (dest.area === "project" && !access) return needsProject();
    if (access && dest.area === "project" && isProjectGroup(access.project) && ["tasks", "activity", "chat"].includes(dest.tab))
      return reply(t("Chọn dự án con để mở mục này.", "Select a subproject to open this section."));
    return { generation: "summary", answer: t("Chạm vào liên kết để mở màn hình.", "Tap the link to open this screen."),
      sources: [{ kind: "help", id: "navigate", title: question, excerpt: dest.area === "project" ? access!.project.name : "DayMate",
        guideDestination: dest, ...(dest.area === "project" && { projectId: idOf(access!.project._id) }) }] };
  }
  if (/^(?:google calendar da ket noi chua|is google calendar connected|trang thai dong bo google calendar)$/.test(text))
    return readAssistantAccount(user, "google", language, googleEnabled);
  if (/^(?:thong bao chua doc|unread notifications|toi co bao nhieu thong bao chua doc)$/.test(text))
    return readAssistantAccount(user, "notifications", language, googleEnabled);
  if (/^(?:loi moi dang cho|pending invitations)$/.test(text))
    return readAssistantAccount(user, "invitations", language, googleEnabled);
  const task = /^(?:(?:tao|them) (?:(?:mot|1) )?(?:cong viec|viec|task)|(?:create|add) (?:a )?task)\b/.exec(command);
  if (task && !/\b(?:nhu the nao|lam sao|huong dan|o dau|how to)\b/.test(command)) {
    if (!allowDrafts) return accessHint("read", language);
    if (!access) return needsProject();
    const title = original.slice(task[0].length).replace(/^[\s:-]+/, "").trim();
    if (!title) return reply(t("Hãy ghi tên việc, ví dụ “Tạo việc Kiểm thử API”.", "Try “Create task Test the API”."));
    if (!/(\b(?:giao|assign|han|due|deadline|mo ta|description|tomorrow|mai)\b)/.test(text)) {
      const { taskDraft } = await projectAssistantTools(access, user, language, new Date(), googleEnabled)
        .run("prepare_task_draft", { title, description: "" });
      if (taskDraft) return { ...reply(t("Mở bản nháp để chọn người phụ trách và hạn trước khi lưu.", "Review the draft to choose an assignee and deadline.")), taskDraft };
      return reply(t("Kiểm tra quyền tạo việc, dự án và độ dài tiêu đề.", "Check your permissions, project and title length."));
    }
  }
  return null;
}

export async function recentApprovals(access: ProjectAccess, language: AnswerLanguage): Promise<ProjectAnswer> {
  if (isProjectGroup(access.project)) return { generation: "conversation", sources: [],
    answer: language === "vi" ? "Dự án tổng không lưu lượt duyệt của từng nhánh. Chọn dự án con để tra nhật ký duyệt."
      : "The parent project does not store approvals from its branches. Select a subproject to check its log." };
  const records = await ProjectActivity.find({ project: access.project._id, kind: "task_status", fromStatus: "review", toStatus: "done" })
    .sort({ _id: -1 }).limit(6).populate("actor", "name").lean();
  const sources = records.map(r => ({
    kind: "project" as const, projectTab: "activity" as const, id: idOf(access.project._id), title: access.project.name,
    excerpt: [(r.actor as unknown as { name?: string })?.name || (language === "vi" ? "Không rõ người duyệt" : "Unknown reviewer"),
      r.title, new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }).format(r.createdAt)].join(" · "),
  }));
  return { generation: "summary", sources, answer: sources.length
    ? [language === "vi" ? "Các lượt duyệt gần nhất trong nhật ký dự án" : "Latest approvals in the project log",
      ...sources.map((s, i) => s.excerpt + " [" + (i + 1) + "]")].join("\n")
    : language === "vi" ? "Chưa có lượt duyệt được ghi trong nhật ký dự án." : "No approvals recorded in the project log yet." };
}
