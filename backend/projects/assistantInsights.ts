import { analyzeProjectSchedule, type ScheduleTask } from "../../shared/taskSchedule.ts";
import { summarizeWorkload, workloadWeekMs, workloadWeekStart } from "../../shared/projectWorkload.ts";
import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { ScheduleBaseline, Task, User } from "../models.ts";
import { idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import { ProjectActivity, TaskWorkLog } from "./trackingModels.ts";
import { answerDate, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";

export const insightTopics = ["risks", "capacity", "time", "activity"] as const;
type Topic = typeof insightTopics[number];
type Row = ScheduleTask & { assignee: string; priority: string; estimatedMinutes?: number | null };
const phrases: [Topic, RegExp][] = [
  ["capacity", /\b(?:qua tai|tai viec|tai cong viec|workload|overloaded|over capacity)\b/u],
  ["time", /\b(?:gio thuc te|thoi gian thuc te|da ghi (?:duoc )?(?:bao nhieu )?gio|hours logged|logged time|actual hours)\b/u],
  ["activity", /\b(?:thay doi gan day|gan day co gi thay doi|hoat dong gan day|recent (?:changes|activity)|what changed)\b/u],
  ["risks", /\b(?:rui ro|tre ban giao|viec gang|critical tasks?|at risk|delivery risks?|lech (?:so voi )?ke hoach goc)\b/u],
];
export function insightTopic(question: string) {
  const text = normalizeQuestion(question);
  if (/\b(?:cach|huong dan|lam sao|how (?:to|do i)|how can i)\b/u.test(text)) return;
  return phrases.find(([, pattern]) => pattern.test(text))?.[0];
}

export function formatInsight(topic: Exclude<Topic, "activity">, language: AnswerLanguage, project: { id: string; name: string },
  rows: Row[], now: Date, options: {
    people?: { id: string; name: string; capacity?: number }[];
    totals?: Map<string, number>; baseline?: number; nextWeek?: boolean;
  }): ProjectAnswer {
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  const duration = (m: number) => [Math.floor(m / 60) ? Math.floor(m / 60) + t(" giờ", "h") : "", m % 60 || !m ? m % 60 + t(" phút", "m") : ""].filter(Boolean).join(" ");
  const sources: ProjectAnswerSource[] = [];
  const lines: string[] = [project.name];
  const add = (row: Row, detail: string) => {
    sources.push({ kind: "task", projectId: project.id, id: row._id, title: row.title, excerpt: detail });
    lines.push("• " + row.title + " · " + detail + " [" + sources.length + "]");
  };
  if (topic === "capacity") {
    const start = workloadWeekStart(+now) + (options.nextWeek ? workloadWeekMs : 0);
    const totals = summarizeWorkload(rows, start);
    const people = (options.people ?? []).map(person => {
      const total = totals.get(person.id);
      const minutes = total?.minutes ?? 0;
      return { ...person, minutes, missing: (total?.unestimated ?? 0) + (total?.unscheduled ?? 0),
        excess: person.capacity === undefined ? 0 : minutes - person.capacity };
    }).sort((a, b) => b.excess - a.excess || b.minutes - a.minutes);
    const above = people.filter(p => p.excess > 0).length;
    lines.push(t("Tuần từ ", "Week of ") + answerDate(new Date(start), language) + " · " +
      t(above + " người vượt tải đã biết.", above + " people above known capacity."));
    for (const p of people.slice(0, 8)) {
      lines.push("• " + p.name + " · " + duration(p.minutes) + (p.capacity === undefined
        ? t(" · chưa đặt giới hạn", " · no capacity set") : " / " + duration(p.capacity)) +
        (p.excess > 0 ? t(" · vượt ", " · over by ") + duration(p.excess) : "") +
        (p.missing ? t(" · thiếu lịch hoặc ước tính cho ", " · missing dates or estimate for ") + p.missing + t(" việc", " tasks") : ""));
    }
    if (people.length > 8) lines.push(t("Hiển thị 8/", "Showing 8/") + people.length);
    lines.push(t("Chỉ tính việc chưa xong của dự án này. Hãy kiểm tra lịch cá nhân trước khi giao thêm.",
      "Only open work in this project is counted. Check personal calendars before assigning more."));
  } else if (topic === "time") {
    const entries = rows.map(row => ({ row, minutes: options.totals?.get(row._id) ?? 0 }));
    const logged = entries.reduce((sum, e) => sum + e.minutes, 0);
    const estimated = rows.reduce((sum, r) => sum + (r.estimatedMinutes ?? 0), 0);
    const missing = rows.filter(r => r.estimatedMinutes == null).length;
    lines.push(t("Đã ghi ", "Logged ") + duration(logged) + t(" · Tổng ước tính đã nhập ", " · Entered estimates ") + duration(estimated));
    if (missing) lines.push(t(missing + " việc chưa có ước tính.", missing + " tasks have no estimate."));
    const delta = (e: typeof entries[number]) => e.minutes - (e.row.estimatedMinutes ?? e.minutes);
    for (const e of entries.filter(e => e.minutes).sort((a, b) => delta(b) - delta(a)).slice(0, 5)) {
      add(e.row, duration(e.minutes) + (e.row.estimatedMinutes == null ? t(" · chưa ước tính", " · no estimate") :
        " / " + duration(e.row.estimatedMinutes)) + (delta(e) > 0 ? t(" · vượt ", " · over by ") + duration(delta(e)) : ""));
    }
  } else {
    const { rows: scheduled, finish, undated } = analyzeProjectSchedule(rows);
    const slack = new Map(scheduled.map(s => [s.task._id, s.slack]));
    const open = rows.filter(row => row.status !== "done");
    const late = (r: Row) => Date.parse(r.dueAt ?? "") < +now;
    const critical = (r: Row) => slack.get(r._id) === 0;
    const conflict = (r: Row) => (slack.get(r._id) ?? 0) < 0;
    lines.push(t("Hoàn thành ", "Completed ") + (rows.length - open.length) + "/" + rows.length +
      t(" · Quá hạn ", " · Overdue ") + open.filter(late).length + t(" · Việc găng ", " · Critical ") + open.filter(critical).length);
    if (Number.isFinite(finish) && options.baseline !== undefined) {
      const drift = Math.round((finish - options.baseline) / 60000);
      lines.push(t("Mốc cuối so với kế hoạch gốc", "Finish vs baseline") + " · " +
        (drift === 0 ? t("đúng mốc", "unchanged") : (drift > 0 ? t("muộn ", "later by ") : t("sớm ", "earlier by ")) + duration(Math.abs(drift))));
    } else lines.push(t("Chưa đủ dữ liệu để so với kế hoạch gốc.", "No comparable baseline and finish yet."));
    const unknown = undated + scheduled.filter(s => s.slack === null).length;
    if (unknown) lines.push(t(unknown + " việc chưa tính được dự phòng.", unknown + " tasks have unknown slack."));
    const rank = (r: Row) => Number(late(r)) * 8 + Number(conflict(r)) * 4 + Number(critical(r)) * 2 + Number(r.priority === "urgent");
    for (const row of open.filter(rank).sort((a, b) => rank(b) - rank(a) || Date.parse(a.dueAt ?? "") - Date.parse(b.dueAt ?? "")).slice(0, 5)) {
      add(row, [late(row) && t("quá hạn", "overdue"), critical(row) && t("không còn dự phòng", "zero slack"),
        conflict(row) && t("mâu thuẫn lịch", "schedule conflict"), row.priority === "urgent" && t("khẩn cấp", "urgent"),
        row.dueAt && answerDate(new Date(row.dueAt), language, true)].filter(Boolean).join(" · "));
    }
    if (sources.length) lines.push(t("Ưu tiên kiểm tra việc đầu danh sách, sau đó xem tác động trước khi dời hạn.",
      "Review the first item, then preview the impact before rescheduling."));
  }
  sources.push({ kind: "project", id: project.id, title: project.name, excerpt: lines[1], projectTab: "tasks" });
  return { generation: "summary", answer: lines.join("\n"), sources };
}

export async function projectInsight(access: ProjectAccess, topic: Topic, language: AnswerLanguage, now: Date, nextWeek = false): Promise<ProjectAnswer> {
  const { project } = access;
  const id = idOf(project._id);
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  if (isProjectGroup(project)) return { generation: "conversation", sources: [], answer:
    t("Hãy chọn một dự án con để xem số liệu của đúng nhóm.", "Select a subproject to inspect a specific team.") };
  if (topic === "activity") {
    const changes = await ProjectActivity.find({ project: project._id }).sort({ _id: -1 }).limit(6).populate("actor assignee", "name").lean();
    const labels = { permissions_changed: t("đổi quyền", "updated permissions"), lead_changed: t("đổi người phụ trách", "changed lead"),
      capacity_changed: t("đổi giới hạn giờ mỗi tuần", "updated weekly capacity"),
      time_logged: t("ghi giờ làm việc", "logged work"), time_removed: t("xóa mục ghi giờ", "removed a time entry"),
      task_created: t("tạo việc", "created a task"), task_deleted: t("xóa việc", "deleted a task"),
      task_status: t("đổi trạng thái", "changed status"), task_assignment: t("đổi phân công", "changed assignment"),
      task_schedule: t("chỉnh lịch", "rescheduled"), baseline_captured: t("chốt kế hoạch gốc", "captured baseline") };
    const sources: ProjectAnswerSource[] = changes.map(c => ({
      kind: "project", id, title: project.name, projectTab: "activity",
      excerpt: [answerDate(c.createdAt, language, true), (c.actor as unknown as { name?: string })?.name, labels[c.kind], c.title,
        (c.assignee as unknown as { name?: string })?.name].filter(Boolean).join(" · "),
    }));
    return { generation: "summary", sources, answer: sources.map((s, i) => s.excerpt + " [" + (i + 1) + "]").join("\n") ||
      t("Chưa có hoạt động được ghi nhận.", "No activity has been recorded yet.") };
  }
  const tasks = await Task.find({ project: project._id }).select("title assignee status priority estimatedMinutes startsAt dueAt dependencies").limit(2001).lean();
  if (tasks.length > 2000) return { generation: "conversation", sources: [], answer: t("Dự án quá lớn để phân tích trong một lượt.", "This project is too large for a single analysis.") };
  const rows = tasks.map(r => ({ ...r, _id: idOf(r._id), assignee: idOf(r.assignee), startsAt: r.startsAt?.toISOString(),
    dueAt: r.dueAt?.toISOString(), dependencies: r.dependencies.map(link => ({ ...link, predecessorId: idOf(link.predecessorId) })) }));
  const opts: Parameters<typeof formatInsight>[5] = { nextWeek };
  if (topic === "capacity") {
    const members = await User.find({ _id: { $in: projectMemberIds(project) } }).select("name").lean();
    opts.people = members.map(m => ({ id: idOf(m._id), name: m.name, capacity: project.workloadCapacity?.get(idOf(m._id)) }));
  } else if (topic === "time") {
    const totals = await TaskWorkLog.aggregate<{ _id: unknown; minutes: number }>([
      { $match: { project: project._id, removedAt: null } }, { $group: { _id: "$task", minutes: { $sum: "$minutes" } } },
    ]);
    opts.totals = new Map(totals.map(e => [idOf(e._id), e.minutes]));
  } else {
    const baseline = await ScheduleBaseline.findById(project._id).lean();
    const end = Math.max(...(baseline?.tasks.flatMap(r => r.dueAt ? [+r.dueAt] : []) ?? []));
    if (Number.isFinite(end)) opts.baseline = end;
  }
  return formatInsight(topic, language, { id, name: project.name }, rows, now, opts);
}
