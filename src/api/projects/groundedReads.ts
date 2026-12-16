import { User } from "../models.ts";
import { idOf, projectAccess, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { answerAgenda } from "./answerAgenda.ts";
import { answerFromFacts, getProjectFacts, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { normalizedWords } from "./answerIntent.ts";
import { answerSharedLinks } from "./answerLinks.ts";
import { loadProjectAnswerRecords } from "./answerRecords.ts";
import { projectContentPattern, rankProjectSources } from "./answerSearch.ts";
import { projectAssistantTools } from "./answerTools.ts";
import { readWorkReport, workProjectScopes } from "./answerWork.ts";
import { answerFromDayMateGuides } from "./dayMateHelp.ts";
import { dayMateGuides } from "./dayMateGuideCatalog.ts";
import { readAssistantAccount } from "./groundedAccount.ts";
import type { PlanStep } from "./groundedPlan.ts";
import { projectInsight } from "./assistantInsights.ts";
import { recentApprovals } from "./assistantActions.ts";

type ReadContext = { userId: string; selected: ProjectAccess | null; now: Date; googleEnabled: boolean };
type ReadState = "verified" | "limited" | "unresolved" | "failed";
export type ReadResult = { state: ReadState; answer: ProjectAnswer };

export function groundedReads({ userId, selected, now, googleEnabled }: ReadContext, language: AnswerLanguage, explicitProject?: string) {
  const t = (vi: string, en: string) => language === "vi" ? vi : en;
  let directory: ReturnType<typeof workProjectScopes> | undefined;
  const projects = () => directory ??= workProjectScopes(null, userId);
  const read = (answer: ProjectAnswer, state: ReadState = "verified"): ReadResult => ({ state, answer });
  const message = (state: ReadState, answer: string) => read({ generation: "summary", answer, sources: [] }, state);
  const unresolved = (vi: string, en: string) => message("unresolved", t(vi, en));

  const scopeFor = async (scope: string | undefined) => {
    if (scope === "all") return null;
    const name = scope && scope !== "selected" ? scope : explicitProject;
    if (!name) return selected ? projectAccess(idOf(selected.project._id), userId) : null;
    const names = await projects();
    const pieces = name.split(/\s+(?:\/|>)\s+/u).map(normalizedWords);
    const title = pieces.at(-1);
    const matches = names.filter((row) => normalizedWords(row.name) === title && (pieces.length < 2 ||
      names.some((parent) => idOf(parent._id) === idOf(row.parentProject) && normalizedWords(parent.name) === pieces[0])));
    if (matches.length !== 1) {
      if (matches.length > 1) return unresolved(
        "Có nhiều dự án cùng tên. Hãy chọn dự án hoặc nêu tên dự án cấp trên.",
        "More than one project has that name. Select one or specify its parent project.",
      );
      return unresolved(
        `Không tìm thấy dự án “${name}” trong phạm vi bạn có quyền xem.`,
        `I couldn't find “${name}” in the projects you can access.`,
      );
    }
    return projectAccess(idOf(matches[0]._id), userId);
  };

  async function run(step: PlanStep): Promise<ReadResult> {
    if (step.op === "draft_task") {
      if (!selected || explicitProject && normalizedWords(explicitProject) !== normalizedWords(selected.project.name)) {
        return unresolved("Hãy mở dự án đích để xem và chỉnh bản nháp công việc.", "Open the target project to review and edit the task draft.");
      }
      const access = await projectAccess(idOf(selected.project._id), userId);
      const draft = await projectAssistantTools(access, userId, language, now, googleEnabled).run("prepare_task_draft", {
        title: step.title, description: step.description,
      });
      return draft.taskDraft ? read({
        generation: "summary", taskDraft: draft.taskDraft, sources: [],
        answer: t("Bản nháp đã sẵn sàng. Mở biểu mẫu để kiểm tra và lưu công việc.",
          "The draft is ready. Open the form to review and save the task."),
      }) : unresolved("Bạn chưa thể tạo bản nháp trong dự án này.", "You cannot prepare a task draft in this project.");
    }
    if (step.op === "account" && step.field === "approval_history") {
      const access = await scopeFor(undefined);
      if (access && "state" in access) return access;
      return access ? read(await recentApprovals(access, language), "limited")
        : unresolved("Chọn dự án để tra nhật ký duyệt.", "Select a project to check approval history.");
    }
    if (step.op === "account") return read(await readAssistantAccount(userId, step.field, language, googleEnabled),
      step.field === "notifications" ? "limited" : "verified");
    if (step.op === "agenda") return read(await answerAgenda(userId, step.period, language, googleEnabled, now, step.filter));
    if (step.op === "projects") {
      const list = (await projects()).filter((row) => !step.query || normalizedWords(row.name).includes(normalizedWords(step.query)));
      const sources: ProjectAnswerSource[] = list.slice(0, 12).map((row) => ({
        kind: "project", id: idOf(row._id), title: row.name, excerpt: row.parentProject ? t("Dự án con", "Subproject") : t("Dự án", "Project"),
      }));
      const heading = t(`Có ${list.length} dự án khớp trong phạm vi bạn có quyền xem.`, `${list.length} projects you can access match the filter.`);
      return read({ generation: "summary", sources, answer: [
        heading, ...sources.map((source, index) => `• ${source.title} [${index + 1}]`),
        list.length > sources.length && t(`Hiển thị ${sources.length}/${list.length} dự án.`, `Showing ${sources.length} of ${list.length} projects.`),
      ].filter(Boolean).join("\n") }, list.length > sources.length ? "limited" : "verified");
    }
    if (step.op === "help") {
      const guide = dayMateGuides.find(({ id }) => id === step.guide.toLowerCase());
      if (!guide) return unresolved("Chưa có hướng dẫn xác minh cho thao tác này.", "There is no verified guide for that operation.");
      // Only use a named destination after checking access. General instructions can be shown without a project.
      if (!step.scope || step.scope === "all") return read(answerFromDayMateGuides([guide], language));
      const target = await scopeFor(step.scope);
      if (!target || "state" in target) return read(answerFromDayMateGuides([guide], language));
      const answer = answerFromDayMateGuides([guide], language);
      return read({ ...answer, sources: answer.sources.map((source) => ({
        ...source, ...(source.guideDestination?.area === "project" && { projectId: idOf(target.project._id) }),
      })) });
    }

    const access = await scopeFor(step.scope);
    if (access && "state" in access) return access;
    if (step.op === "work") {
      const assignee = step.assignee === undefined ? "me" : step.assignee;
      if (!access && (assignee !== "me" || step.assigneeRole)) return unresolved("Hãy chọn dự án để tra công việc của thành viên.", "Select a project to look up a teammate's work.");
      const report = await readWorkReport(access, userId, { assignee, assigneeRole: step.assigneeRole, status: step.status, period: step.period }, language, now);
      return report ? read(report) : unresolved(
        "Không xác định được một thành viên duy nhất. Hãy nêu tên đầy đủ hoặc dự án con.",
        "I could not identify a unique member. Give the full name or subproject.",
      );
    }
    if (!access) return unresolved("Cần tên hoặc phạm vi một dự án để tra phần này.", "This lookup needs a project name or project scope.");
    if (step.op === "insight") return read(await projectInsight(access, step.topic, language, now, step.week === "next"));
    if (step.op === "project") return read(answerFromFacts(await getProjectFacts(access, userId, language, [...new Set(step.fields)])));

    const { kind, query, from, through, channel, by, latest } = step;
    if (from && through && from > through) return unresolved("Khoảng thời gian tra cứu không hợp lệ.", "The date range is invalid.");
    if (kind === "task" || kind === "event") {
      if (channel || latest || kind === "event" && (by || step.status || step.dateField)) return unresolved(
        "Loại dữ liệu này không hỗ trợ bộ lọc đã yêu cầu.", "This record type does not support the requested filter.",
      );
      const result = await projectAssistantTools(access, userId, language, now, googleEnabled).run("search_project", {
        kind, query, assignee: kind === "task" ? by ?? null : null, from: from ?? null, through: through ?? null,
        status: step.status ?? null, date_field: step.dateField ?? null,
      });
      if (!result.evidence) return unresolved(
        "Không xác định được bộ lọc hoặc người thực hiện trong dự án này.", "I could not resolve the filter or assignee in this project.",
      );
      const sources = result.evidence.map(({ text: _text, ...row }) => row);
      return rowsAnswer(sources, idOf(access.project._id), access.project.name);
    }
    if (step.status || step.dateField || channel && kind === "post") return unresolved(
      "Loại dữ liệu này không hỗ trợ bộ lọc đã yêu cầu.", "This record type does not support the requested filter.",
    );
    let authorId: string | undefined;
    if (by) {
      if (by === "me") authorId = userId;
      else {
        const roster = await User.find({ _id: { $in: projectMemberIds(access.project) } }).select("name").lean();
        const matches = roster.filter((person) => normalizeQuestion(person.name) === normalizeQuestion(by));
        if (matches.length !== 1) return unresolved("Hãy xác định người chia sẻ bằng tên đầy đủ.", "Please give a unique full name for the sender.");
        authorId = idOf(matches[0]._id);
      }
    }
    const start = from ? new Date(`${from}T00:00:00+07:00`) : undefined;
    const before = through ? new Date(+new Date(`${through}T00:00:00+07:00`) + 86_400_000) : undefined;
    if (kind === "link") return read(await answerSharedLinks(access, userId, language, query, now, { channel, authorId, from: start, before, latest }), "limited");
    const records = await loadProjectAnswerRecords(access, userId, language, {
      keyword: query, taskFilter: null, eventFilter: null, searchConversations: true, conversationKind: channel ? "message" : kind,
      authorId, authoredAfter: start, authoredBefore: before, channel, contentPattern: projectContentPattern(query),
    });
    const matches = records.records.filter((source) => source.kind === kind ||
      kind === "file" && source.kind === "message" && source.title.includes(" · #"));
    const ranked = rankProjectSources(matches, query, { file: kind === "file", includeUnmatched: !query });
    if (latest && ranked.length) {
      const dates = new Map([
        ...records.files.map((row) => [idOf(row._id), Number(row.createdAt)] as const),
        ...records.messages.map((row) => [idOf(row._id), row.timestamp] as const),
        ...records.posts.map((row) => [idOf(row._id), Number(row.createdAt)] as const),
      ]);
      ranked.sort((a, b) => (dates.get(b.id) ?? 0) - (dates.get(a.id) ?? 0));
    }
    return rowsAnswer(ranked.slice(0, latest ? 1 : 6), idOf(access.project._id), access.project.name);
  }

  function rowsAnswer(sources: ProjectAnswerSource[], projectId: string, name: string): ReadResult {
    const scoped = sources.map((source) => ({ projectId, ...source }));
    const heading = t(`Kết quả trong phạm vi “${name}”`, `Results in “${name}”`);
    const qualifier = t("Danh sách này chỉ gồm các mục phù hợp trong phạm vi đã tra.", "This list covers matching items in the records searched.");
    const lines = scoped.length ? [heading,
      ...scoped.map((source, index) => `• ${source.title} · ${source.excerpt} [${index + 1}]`), qualifier,
    ] : [heading, t("Chưa thấy mục khớp trong dữ liệu đã tra.", "No match was found in the records searched.")];
    return read({ generation: "summary", answer: lines.join("\n"), sources: scoped }, "limited");
  }
  return run;
}
