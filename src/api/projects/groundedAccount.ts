import { readGoogleCalendarStatus } from "../calendar/googleRoutes.ts";
import { listContactsForUser } from "../contactService.ts";
import { readNotificationInbox } from "../notifications.ts";
import type { DayMateGuideDestination, ProjectAnswer } from "../../shared/projectAnswers.ts";
import type { AnswerLanguage } from "./answerFacts.ts";
import { answerDate } from "./answerFacts.ts";
import { readProjectInvitations } from "./invitationRoutes.ts";
import type { PlanStep } from "./groundedPlan.ts";

export async function readAssistantAccount(userId: string, field: Extract<PlanStep, { op: "account" }>["field"], language: AnswerLanguage, googleEnabled: boolean): Promise<ProjectAnswer> {
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  const result = (title: string, summary: string, destination?: DayMateGuideDestination, details: string[] = []): ProjectAnswer => ({
    generation: "summary",
    answer: [summary, ...details].join("\n"),
    sources: [{ kind: "account", id: field, title, excerpt: summary, guideDestination: destination }],
  });
  if (field === "invitations") {
    const invitations = await readProjectInvitations(userId);
    const rows = invitations.slice(0, 6).flatMap(({ project }) => project ? [`• ${project.name}`] : []);
    return result(t("Lời mời dự án", "Project invitations"),
      t(`Bạn có ${invitations.length} lời mời dự án đang chờ.`, `You have ${invitations.length} pending project invitations.`),
      { area: "app", view: "notifications" }, rows);
  }
  if (field === "contacts") {
    const contacts = await listContactsForUser(userId);
    return result(t("Danh bạ DayMate", "DayMate contacts"),
      t(`Danh bạ DayMate có ${contacts.length} liên hệ.`, `Your DayMate directory has ${contacts.length} contacts.`),
      { area: "app", view: "messages" });
  }
  if (field === "notifications") {
    const items = await readNotificationInbox(userId, 50);
    const unread = items.filter((item) => !item.readAt);
    return result(t("Hộp thông báo", "Inbox"),
      t(`Trong ${items.length} thông báo bạn được xem từ lượt tải gần nhất, ${unread.length} mục chưa đọc.`,
        `Of the ${items.length} notifications visible in the latest inbox load, ${unread.length} are unread.`),
      { area: "app", view: "notifications" }, unread.slice(0, 5).map((item) => `• ${item.title}`));
  }
  if (field === "google") {
    const status = await readGoogleCalendarStatus(googleEnabled, userId);
    const state = !status.configured ? t("Máy chủ chưa cấu hình Google Calendar.", "Google Calendar is unavailable on this server.")
      : status.requiresReconnect ? t("Google Calendar cần kết nối lại.", "Google Calendar needs to be reconnected.")
        : status.connected ? t("Google Calendar đang kết nối.", "Google Calendar is connected.")
          : t("Tài khoản này chưa kết nối Google Calendar.", "This account has no Google Calendar connection.");
    const details = status.connected ? [
      t(`Lịch Google chính: ${status.primaryGranted ? "có quyền xem" : "chưa cấp quyền xem"}. Google Tasks: ${status.tasksGranted ? "có quyền xem" : "chưa cấp quyền xem"}.`,
        `Primary Google Calendar access: ${status.primaryGranted ? "granted" : "not granted"}. Google Tasks access: ${status.tasksGranted ? "granted" : "not granted"}.`),
      ...(status.lastSyncedAt ? [t(`Lần đồng bộ gần nhất: ${answerDate(status.lastSyncedAt, language, true)}.`,
        `Last completed sync: ${answerDate(status.lastSyncedAt, language, true)}.`)] : []),
    ] : [];
    return result("Google Calendar", state, { area: "account", page: "integrations" }, details);
  }
  if (field === "device_reminders") return result(t("Lời nhắc trên thiết bị", "Device reminders"), t(
    "Quyền thông báo và thời gian nhắc được lưu trên từng thiết bị. Mở Cá nhân → Cài đặt → Thông báo và lời nhắc để kiểm tra thiết bị này.",
    "Notification permission and reminder lead times are stored per device. Open Account → Settings → Notifications and reminders to check this device.",
  ), { area: "account", page: "reminders" });
  return result(t("Lịch sử duyệt công việc", "Task approval history"), t(
    "Bản ghi công việc lưu trạng thái, thời điểm hoàn thành và ghi chú. Bản ghi công việc chưa lưu danh tính người đã duyệt.",
    "The task record stores status, completion time, and notes. It does not store the approver's identity.",
  ));
}
