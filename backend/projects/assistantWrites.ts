import mongoose, { Schema } from "mongoose";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { Event, Task } from "../models.ts";
import { HttpError, idOf, type ProjectAccess } from "../projectAccess.ts";
import { createEvent, editEvent, removeEvent } from "../calendar/routes.ts";
import { createTask, editTask, removeTask } from "../tasks/routes.ts";
import { createChildProject, createProject, editProject, removeProject } from "./routes.ts";
import { directAccess } from "./assistantAccess.ts";
import { answerDate, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { isExplicitRequest, needsExactTarget, parseDirectCommand } from "./assistantCommands.ts";
import { calendarTime, vnDate } from "./calendarTime.ts";
import { checkWindow, parseEventText } from "./assistantCalendar.ts";

// A retry cannot repeat a write, even across server restarts. Keep no chat text.
const receipts = mongoose.model("AssistantReceipt", new Schema({
  _id: String, operation: String, state: String, expiresAt: { type: Date, expires: 0 },
}));

type Request = {
  question: string;
  userId: string;
  language: AnswerLanguage;
  actionId: string;
  access: ProjectAccess | null;
  googleEnabled: boolean;
  proposal: ProjectAnswer | null;
};

export async function runAssistantWrite(input: Request): Promise<ProjectAnswer | null> {
  const { question, userId, access, actionId, language, googleEnabled, proposal } = input;
  const scopeId = access ? idOf(access.project._id) : null;
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  const say = (answer: string): ProjectAnswer => ({ generation: "conversation", answer, sources: [] });
  const command = parseDirectCommand(question);
  const draft = proposal?.eventDraft;
  if (!command && !draft) {
    if (!needsExactTarget(question)) return null;
    return say(t("Mình chưa thay đổi dữ liệu. Hãy chọn đúng phạm vi và ghi chính xác tên trong ngoặc kép, ví dụ Duyệt việc “Kiểm thử API”.",
      "Nothing changed. Select the right scope and put one exact name in quotes, e.g. Approve task “Test API”."));
  }
  if (!isExplicitRequest(question)) return null;
  const key = userId + ":" + actionId;
  const duplicate = () => say(t("Mã lệnh này đã được tiếp nhận. Hãy kiểm tra dữ liệu trước khi gửi lệnh mới.",
    "This request was already received. Check the result before issuing a new command."));
  // A successful creation can look like a conflicting draft when a response was lost.
  if (draft && !proposal.immediateEligible && await receipts.exists({ _id: key })) return duplicate();
  const save = async (operation: string, write: () => Promise<ProjectAnswer>) => {
    if (!await directAccess(userId)) throw new HttpError(403, t("Quyền thực hiện ngay đã tắt.", "Immediate actions are off."));
    try {
      await receipts.create({ _id: key, operation, state: "pending", expiresAt: new Date(Date.now() + 7 * 86400000) });
    } catch (err) {
      if (!(err instanceof mongoose.mongo.MongoServerError && err.code === 11000)) throw err;
      return duplicate();
    }
    let state = "unconfirmed";
    try {
      const result = await write();
      state = "done";
      return result;
    } finally {
      // Losing the status update must not turn a committed operation into a retry.
      await receipts.updateOne({ _id: key }, { $set: { state } })
        .catch(() => console.warn("[assistant] could not update action status"));
    }
  };
  const done = (answer: string, entity: "project" | "task" | "event", id: string, title: string,
    projectId: string | null, removed = false): ProjectAnswer => {
    const sources: ProjectAnswerSource[] = removed ? [] : [{
      kind: entity, id, title, ...(projectId && { projectId }), excerpt: answer,
    }];
    return { generation: "summary", answer, sources, change: { entity, id, projectId, removed } };
  };
  const choose = () => say(t("Chọn dự án ở đầu cuộc trò chuyện rồi gửi lại lệnh.", "Select the project above and repeat your command."));
  const ambiguous = () => say(t("Không tìm thấy đúng một mục khớp tên trong phạm vi này. Kiểm tra tên hoặc mở danh sách để chọn. Chưa có thay đổi.",
    "I could not find exactly one matching item in this scope. Check the name or select it manually. Nothing changed."));
  if (draft) {
    // A model response or a short reply to a previous draft is never a write command.
    const local = parseEventText(question, new Date());
    if (!local.title || !local.day || !local.time || local.invalid || !proposal.immediateEligible) return null;
    return save("event.create", async () => {
      const saved = await createEvent(userId, { ...draft, requestId: actionId }, googleEnabled);
      const start = answerDate(saved.startsAt, language, true);
      const end = answerDate(saved.endsAt, language, true);
      return done(t("Đã thêm", "Added") + " “" + saved.title + "” · " +
        (draft.projectId ? access?.project.name : t("Lịch cá nhân", "Personal calendar")) + "\n" + start + " – " + end,
      "event", idOf(saved._id), saved.title, draft.projectId);
    });
  }
  if (!command) return null;
  const { operation, entity, name, value } = command;
  const summary = (verb: string) => verb + " “" + name + "”" + (operation === "rename" ? " → “" + value + "”" : "");
  const edited = operation === "rename" ? t("Đã đổi tên", "Renamed") : t("Đã sửa mô tả", "Updated description for");
  if (entity === "project" && operation === "create") {
    const child = command.kind === "child";
    if (child && !access) return choose();
    return save(child ? "project.child" : "project.create", async () => {
      const row = child && access ? await createChildProject(userId, idOf(access.project._id), { name, version: access.project.version })
        : await createProject(userId, { name, kind: command.kind });
      return done(summary(child ? t("Đã tạo dự án con", "Created subproject") : t("Đã tạo dự án", "Created project")),
        "project", idOf(row._id), name, idOf(row._id));
    });
  }
  if (entity === "event") {
    const rows = await Event.find({ ...(scopeId ? { project: scopeId } : { project: null, createdBy: userId }), title: name })
      .limit(2).lean();
    if (rows.length !== 1) return ambiguous();
    const row = rows[0];
    const id = idOf(row._id);
    const expected = { title: name, project: scopeId ?? "", updatedAt: row.updatedAt };
    if (operation === "remove") return save("event.remove", async () => {
      await removeEvent(userId, id, googleEnabled, expected);
      return done(summary(t("Đã xóa sự kiện", "Deleted event")), entity, id, name, scopeId, true);
    });
    if (operation === "move" && value) {
      if (/\b(?:nhac|remind|hang ngay|moi ngay|lap lai|weekly|daily|every|recurring|all day|ca ngay|moi them|invite)\b/.test(normalizeQuestion(value)))
        return say(t("Lệnh dời lịch chỉ thay đổi thời gian của một sự kiện. Mở lịch để chỉnh thêm.", "Only the time of one event can be moved. Open Calendar for other edits."));
      const { time, day, duration, invalid } = calendarTime(value, new Date());
      const start = Date.parse(day + "T" + time + ":00+07:00");
      if (invalid || !day || !time || !Number.isFinite(start) || vnDate(start) !== day || start <= Date.now() || row.kind === "project_deadline" || row.allDay)
        return say(t("Chỉ dời được sự kiện có giờ. Hãy ghi ngày và giờ mới trong tương lai.", "Specify a future date and time for a timed event."));
      const end = start + (duration === null ? +row.endsAt - +row.startsAt : duration * 60000);
      if ((await checkWindow(userId, start, end, googleEnabled, id)).count)
        return say(t("Giờ mới trùng lịch. Mình giữ nguyên lịch cũ. Bạn chọn giờ khác nhé.", "That slot is busy. The event has not moved."));
      return save("event.move", async () => {
        const saved = await editEvent(userId, id, { startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() }, googleEnabled, expected);
        return done(summary(t("Đã dời", "Moved")) + " · " + answerDate(saved.startsAt, language, true), entity, id, name, scopeId);
      });
    }
    if (operation !== "rename" || !value) return null;
    return save("event.rename", async () => {
      await editEvent(userId, id, { title: value }, googleEnabled, expected);
      return done(summary(edited), entity, id, value, scopeId);
    });
  }
  if (!access || !scopeId) return choose();
  if (entity === "project") {
    if (name !== access.project.name) return ambiguous();
    const version = access.project.version;
    if (operation === "remove") return save("project.remove", async () => {
      await removeProject(userId, scopeId, { version });
      return done(summary(t("Đã chuyển vào thùng rác", "Moved to trash")), entity, scopeId, name, scopeId, true);
    });
    if (!value || !["rename", "describe"].includes(operation)) return null;
    return save("project." + operation, async () => {
      const row = await editProject(userId, scopeId, { version, [operation === "rename" ? "name" : "description"]: value });
      return done(summary(edited), entity, scopeId, row.name, scopeId);
    });
  }
  if (operation === "create") return save("task.create", async () => {
    const row = await createTask(userId, scopeId, { title: name });
    return done(summary(t("Đã tạo việc", "Created task")), entity, idOf(row._id), name, scopeId);
  });
  const rows = await Task.find({ project: scopeId, title: name }).limit(2).lean();
  if (rows.length !== 1) return ambiguous();
  const row = rows[0];
  const id = idOf(row._id);
  const version = row.version;
  if (operation === "remove") return save("task.remove", async () => {
    await removeTask(userId, scopeId, id, version);
    return done(summary(t("Đã xóa việc", "Deleted task")), entity, id, name, scopeId, true);
  });
  if (operation === "approve" && row.status !== "review")
    return say(t("Chỉ duyệt được công việc đang chờ duyệt.", "Only tasks awaiting review can be approved."));
  return save("task." + operation, async () => {
    const patch = operation === "approve" ? { status: "done" } : operation === "rename" ? { title: value } : { description: value };
    const saved = await editTask(userId, scopeId, id, { version, ...patch });
    return done(summary(operation === "approve" ? t("Đã duyệt", "Approved") : edited), entity, id, saved.title, scopeId);
  });
}
