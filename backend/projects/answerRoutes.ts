import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { idOf, projectAccess } from "../projectAccess.ts";
import { workloadWeekStart, workloadWeekMs } from "../../shared/projectWorkload.ts";
import { groundedAssistantFlow, projectAnswerHistoryLimit, projectAnswerMinLength, type ProjectAnswer } from "../../shared/projectAnswers.ts";
import { asksForWritingHelp, assistantNamePattern, prepareAssistantTurn } from "./answerConversation.ts";
import { answerDate, answerFromFacts, asksAboutViewerAccess, getProjectFacts, normalizeQuestion, projectFactTopics } from "./answerFacts.ts";
import { alternateSearchTerms, answerWithModel, draftAssistantMessage } from "./answerModel.ts";
import { answerWithCloud } from "./answerCloud.ts";
import { answerDayMateHelp, asksHowToUseDayMate } from "./dayMateHelp.ts";
import { loadProjectAnswerRecords } from "./answerRecords.ts";
import { rankProjectSources, searchTerms } from "./answerSearch.ts";
import { planNamedWork, planWorkQuestion, readWorkReport, taskLabels, workProjectScopes } from "./answerWork.ts";
import { answerAgenda, planAgendaQuestion } from "./answerAgenda.ts";
import { allProjectsPattern, approvalHistoryQuestion, approvalPermission, combineProjectAnswers, followUpPattern,
  projectContextPattern, projectNameCandidates, questionParts, quotedProjectName } from "./answerIntent.ts";
import { answerSharedLinks, asksForSharedLink } from "./answerLinks.ts";
import { answerWithGrounding } from "./groundedAssistant.ts";
import { insightTopic, projectInsight } from "./assistantInsights.ts";
import { calendarAvailability, calendarProposal } from "./assistantCalendar.ts";
import { directAssistantAction, recentApprovals } from "./assistantActions.ts";
import { accessHint, directAccess, projectCount, readAssistantLevel } from "./assistantAccess.ts";
import { isExplicitRequest } from "./assistantCommands.ts";
import { runAssistantWrite } from "./assistantWrites.ts";

const answerInput = z.object({
  actionId: z.string().uuid().optional(),
  question: z.string().trim().min(projectAnswerMinLength).max(500),
  language: z.enum(["vi", "en"]).default("vi"),
  history: z.array(z.string().trim().min(projectAnswerMinLength).max(500)).max(3).default([]),
  context: z.array(z.object({
    question: z.string().trim().min(projectAnswerMinLength).max(500),
    answer: z.string().trim().min(1).max(900),
  }).strict()).max(projectAnswerHistoryLimit).default([]),
  preferredName: z.string().trim().max(48).regex(assistantNamePattern).optional(),
  flow: z.literal(groundedAssistantFlow).optional(),
}).strict();
const overduePattern = /\b(overdue|late|past due|qua han|tre han|tre deadline)\b/g;
const weekPattern = /\b(tuan nay|this week)\b/g;

function mentionedRecord<T extends { title: string }>(rows: T[], input: string) {
  const wholeWords = (text: string) => ` ${normalizeQuestion(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const keyword = wholeWords(input);
  const matches = rows.filter((row) => keyword.includes(wholeWords(row.title)));
  return matches.length === 1 ? matches[0] : undefined;
}

export function installProjectAnswerRoutes(app: Express, googleEnabled = false) {
  const answer: RequestHandler = async (req, res) => {
    const input = answerInput.parse(req.body);
    const userId = req.userId!;
    const projectId = typeof req.params.projectId === "string" ? req.params.projectId : null;
    const level = await readAssistantLevel(userId);
    const allowDrafts = level === "confirm";
    const turn = prepareAssistantTurn(input.question, input.language, input.history, level, input.preferredName);
    const { question, language, history } = turn;
    const t = (vi: string, en: string) => language === "en" ? en : vi;
    const send = (response: ProjectAnswer) => {
      const result = !allowDrafts && (response.taskDraft || response.eventDraft) ? accessHint("read", language) : response;
      return res.json({
        ...result,
        answer: turn.greeting && result.answer ? `${turn.greeting}\n\n${result.answer}` : result.answer,
        preferredName: turn.preferredName,
      } satisfies ProjectAnswer);
    };
    if (level === "guide") {
      send(turn.casualAnswer ? { answer: turn.casualAnswer, generation: "conversation", sources: [] }
        : answerDayMateHelp(question, history.at(-1) ?? "", language) ?? accessHint("guide", language));
      return;
    }
    const initialAccess = projectId ? await projectAccess(projectId, userId) : null;
    if (turn.casualAnswer) {
      send({ answer: turn.casualAnswer, generation: "conversation", sources: [] });
      return;
    }
    const single = questionParts(question).length === 1;
    const proposal = await calendarProposal(question, input.context, language, userId, initialAccess, googleEnabled, new Date(), allowDrafts);
    if (single && allowDrafts && input.actionId && isExplicitRequest(input.question)) {
      if (!await directAccess(userId)) {
        send({ generation: "conversation", sources: [], answer: t("Quyền thực hiện ngay đã tắt. Kiểm tra lại Cài đặt.", "Immediate actions are off. Check Settings.") });
        return;
      }
      const written = await runAssistantWrite({ question, language, userId, actionId: input.actionId, access: initialAccess, googleEnabled, proposal });
      if (written) { send(written); return; }
    }
    const action = proposal
      ?? (single ? await calendarAvailability(question, language, userId, googleEnabled, new Date()) : null)
      ?? (single && asksHowToUseDayMate(question) && /^(?:tao|them|duyet|xoa|create|delete|approve)\b/.test(normalizeQuestion(question))
      ? answerDayMateHelp(question, history.at(-1) ?? "", language) : null)
      ?? (single ? await projectCount(question, userId, language) : null)
      ?? await directAssistantAction(question, language, userId, initialAccess, googleEnabled, allowDrafts);
    if (action) {
      send(action);
      return;
    }
    // An explicit personal agenda takes precedence over the selected project.
    const plain = normalizeQuestion(question);
    const previous = input.context.at(-1)?.question ?? history.at(-1) ?? "";
    const personalAgenda = /\b(?:lich (?:cua (?:toi|minh)|ca nhan)|my (?:calendar|agenda|schedule))\b/;
    if (questionParts(question).length === 1 && !asksForWritingHelp(question) &&
        (personalAgenda.test(plain) || followUpPattern.test(plain) && personalAgenda.test(normalizeQuestion(previous)))) {
      const period = planAgendaQuestion(question, previous);
      if (period && !/\b(?:trung|ranh|con trong|free|conflict|overlap|available|busy|google)\b/.test(plain)) {
        send(await answerAgenda(userId, period, language, googleEnabled));
        return;
      }
    }
    const ground = input.flow === groundedAssistantFlow && process.env.DAYMATE_AI_PROVIDER !== "openai";
    if (ground && !asksForWritingHelp(question)) {
      const grounded = await answerWithGrounding({ access: initialAccess, userId, question, history, context: input.context, language, googleEnabled, allowDrafts });
      if (grounded) {
        res.setHeader("X-DayMate-Assistant", groundedAssistantFlow);
        if (grounded.model) res.setHeader("X-DayMate-Model", grounded.model);
        res.setHeader("X-DayMate-Tools", grounded.steps.join(","));
        send(grounded.answer);
        return;
      }
      res.setHeader("X-DayMate-Assistant", "grounded-fallback");
    }
    const answers: ProjectAnswer[] = [];
    const parts = questionParts(question);
    const reply = (result: ProjectAnswer) => answers.push(parts.length > 1 && !result.answer
      ? { ...result, answer: t(
        "Các nguồn hiện có chưa đủ để trả lời phần này.",
        "The available sources do not establish an answer for this part.",
      ) }
      : result);
    let visibleProjects: ReturnType<typeof workProjectScopes> | undefined;
    for (const part of parts) {
      try {
        await resolvePart(part);
      } catch (error) {
        if (parts.length === 1) throw error;
        console.warn("[project-assistant] could not resolve part of a question");
        reply({ generation: "conversation", answer: t(
          `Hiện chưa tra được phần “${part}”. Bạn có thể thử lại phần này.`,
          `I couldn't check “${part}” right now. Try asking that part again.`,
        ), sources: [] });
      }
    }
    send(answers.length === 1 ? answers[0] : combineProjectAnswers(answers));

    async function resolvePart(question: string) {
      let access = initialAccess;
      const previousQuestion = history.at(-1) ?? "";
      const scopeQuestion = normalizeQuestion(question);
      const wantsAllProjects = allProjectsPattern.test(scopeQuestion);
      const viewerAccessQuestion = asksAboutViewerAccess(question);
      const work = viewerAccessQuestion ? null : planWorkQuestion(question, previousQuestion);
      if (wantsAllProjects) access = null;
      const explicitScope = projectContextPattern.test(scopeQuestion);
      const contextualFollowUp = followUpPattern.test(scopeQuestion);
      if (!wantsAllProjects && (explicitScope || contextualFollowUp || !access && !work)) {
        const visible = await (visibleProjects ??= workProjectScopes(null, userId));
        const candidates = initialAccess && !visible.some((row) => idOf(row._id) === idOf(initialAccess.project._id))
          ? [...visible, initialAccess.project] : visible;
        const names = projectNameCandidates(candidates, scopeQuestion);
        const explicitName = quotedProjectName(scopeQuestion);
        const matches = names.length || explicitName ? names : contextualFollowUp ? projectNameCandidates(candidates, normalizeQuestion(previousQuestion)) : [];
        const projectList = /\b(?:my projects|projects can i (?:see|access)|cac du an cua (?:toi|minh)|danh sach du an|xem (?:nhung |cac )?du an nao)\b/u.test(scopeQuestion);
        if (matches.length > 1 && (explicitScope || !access)) {
          reply({ generation: "conversation", answer: t("Có nhiều dự án trùng tên hoặc phù hợp. Bạn muốn hỏi dự án nào?",
            "More than one project matches. Which project do you mean?"), sources: [] });
          return;
        }
        if (matches.length === 1 && idOf(matches[0]._id) !== idOf(access?.project._id)) {
          access = await projectAccess(idOf(matches[0]._id), userId);
        } else if (!matches.length && explicitName && !projectList) {
          reply({ generation: "conversation", answer: t("Không tìm thấy dự án có tên đó trong phạm vi bạn có quyền xem.",
            "I couldn't find a project with that name in the projects you can access."), sources: [] });
          return;
        }
      }

      if (approvalHistoryQuestion.test(scopeQuestion) && !approvalPermission.test(scopeQuestion)) {
        reply(access ? await recentApprovals(access, language) : { generation: "conversation", sources: [],
          answer: t("Chọn dự án để tra nhật ký duyệt.", "Select a project to check approval history.") });
        return;
      }
      if (approvalPermission.test(scopeQuestion)) {
        const lines = [
          t("Chủ dự án có thể duyệt công việc của dự án riêng. Trong nhóm dự án, Chủ dự án tổng và Người phụ trách dự án con có quyền duyệt trong phạm vi họ quản lý. Người phụ trách không tự duyệt công việc được giao cho mình.",
            "The project owner can approve work in a standalone project. In a program, the program owner and the subproject lead can approve tasks in their management scope. A subproject lead cannot approve their own assigned task."),
          access?.archived && t("Dự án này hiện chỉ cho xem vì đã được lưu trữ.", "This project is currently archived and read-only."),
          access && t(access.project.reviewRequired ? "Dự án này đang yêu cầu duyệt công việc." : "Dự án này không bật yêu cầu duyệt bắt buộc.",
            access.project.reviewRequired ? "This project requires task approval." : "This project doesn't require task approval."),
        ].filter(Boolean);
        reply({ generation: "summary", answer: lines.join("\n\n"), sources: access
          ? [{ id: idOf(access.project._id), kind: "project", projectTab: "members", title: access.project.name, excerpt: String(lines.at(-1)) }]
          : [] });
        return;
      }
      const topic = insightTopic(question);
      if (topic && !asksForWritingHelp(question)) {
        reply(access ? await projectInsight(access, topic, language, new Date(), /\b(tuan sau|tuan toi|next week)\b/.test(scopeQuestion)) :
          { generation: "conversation", sources: [], answer: t("Chọn dự án bạn muốn phân tích ở đầu cuộc trò chuyện.", "Select the project to analyse at the top of this chat.") });
        return;
      }
      const guideAnswer = answerDayMateHelp(question, previousQuestion, language);
      if (guideAnswer && !work) {
        reply(guideAnswer);
        return;
      }
      const agenda = !access && !work && !wantsAllProjects ? planAgendaQuestion(question, previousQuestion) : null;
      if (agenda) {
        reply(await answerAgenda(userId, agenda, language, googleEnabled));
        return;
      }
      if (!access) {
        if (explicitScope || !work || contextualFollowUp) {
          if (/\b(?:my projects|projects can i (?:see|access)|cac du an cua (?:toi|minh)|danh sach du an|xem (?:nhung |cac )?du an nao)\b/u.test(scopeQuestion) && !work) {
            const visible = await (visibleProjects ??= workProjectScopes(null, userId));
            const sources = visible.slice(0, 12).map((row) => ({
              kind: "project" as const, id: idOf(row._id), title: row.name,
              excerpt: row.parentProject ? t("Dự án con", "Subproject") : t("Dự án", "Project"),
            }));
            reply({ generation: "summary", answer: [
              t(`Bạn có quyền xem ${visible.length} dự án.`, `You can access ${visible.length} projects.`),
              ...sources.map((source, index) => `• ${source.title} [${index + 1}]`),
              visible.length > sources.length ? t("Dùng bộ chọn phạm vi để mở toàn bộ danh sách.", "Open the scope picker for the full list.") : "",
            ].filter(Boolean).join("\n"), sources });
            return;
          }
        }
      }
      const needsScope = !access && explicitScope && !wantsAllProjects;
      if (work && !needsScope) {
        const report = await readWorkReport(access, userId, work, language);
        if (report) {
          reply(report);
          return;
        }
      }
      if (access && !work) {
        const report = await planNamedWork(question, access, userId, language, previousQuestion);
        if (report) {
          reply(report);
          return;
        }
      }
      if (access && asksForSharedLink(scopeQuestion)) {
        const links = await answerSharedLinks(access, userId, language, question);
        const possibleFile = /\b(?:files?|tep|tai lieu|attachments?|documents?)\b/u.test(scopeQuestion) &&
          !/\b(?:kenh|channel|sent by|shared by|do .+ gui|tuan nay|hom nay|this week|today)\b|#/u.test(scopeQuestion);
        if (links.sources.length || !possibleFile || links.generation === "conversation") {
          reply(links);
          return;
        }
      }
      if (!access) {
        const cloud = ground && !asksForWritingHelp(question) || needsScope && work ? null : await answerWithCloud(null, userId, question, history, input.context, language, googleEnabled, allowDrafts);
        if (cloud) reply(cloud);
        else if (needsScope) reply({ generation: "conversation", sources: [], answer: t(
          "Bạn đang hỏi về dự án nào? Chọn một dự án ở bộ chọn phạm vi hoặc gửi tên dự án đầy đủ.",
          "Which project do you mean? Pick a project in the scope selector or send its full name.",
        ) });
        else reply({ generation: "conversation", answer: t(
          ground ? "Mình chưa xác định được dữ liệu cần tra cho yêu cầu này. Bạn có thể thử lại hoặc nêu tên màn hình, dự án hay bản ghi liên quan."
            : "Bạn có thể hỏi cách dùng DayMate, việc bạn được giao hoặc chọn một dự án để tra cứu chi tiết. Bạn muốn xem phần nào?",
          ground ? "I couldn't determine which data to look up. Try again or name the relevant screen, project, or record."
            : "Ask how to use DayMate, check your assignments, or select a project to look up its details. What would you like to see?",
        ), sources: [] });
        return;
      }
      const { project } = access;
      const topics = projectFactTopics(question, project.name, previousQuestion);
      if (viewerAccessQuestion) {
        reply(answerFromFacts(await getProjectFacts(access, userId, language, ["viewerAccess", ...topics])));
        return;
      }
      if (topics.length === 1 && topics[0] === "children") {
        reply(answerFromFacts(await getProjectFacts(access, userId, language, topics)));
        return;
      }
      const cloudAnswer = ground && !asksForWritingHelp(question) ? null : await answerWithCloud(access, userId, question, history, input.context, language, googleEnabled, allowDrafts);
      if (cloudAnswer) {
        reply(cloudAnswer);
        return;
      }
      if (asksForWritingHelp(question)) {
        const draft = await draftAssistantMessage(question, language);
        const answer = draft
          ? t(`Bạn có thể dùng bản nháp này:\n\n${draft}`, `Here’s a draft you can adapt:\n\n${draft}`)
          : t("Mình chưa tạo được bản nháp riêng lúc này. Bạn có thể bắt đầu bằng lời chào, nêu rõ việc cần làm và kết bằng thời hạn hoặc bước tiếp theo.",
            "I can’t generate a custom draft right now. Start with a greeting, say what needs to happen, and close with the deadline or next step.");
        reply({ answer, generation: "conversation", sources: [] });
        return;
      }
      const keyword = normalizeQuestion(question);
      if (topics.length) {
        reply(answerFromFacts(await getProjectFacts(access, userId, language, topics)));
        return;
      }

      const now = Date.now();
      const weekStart = workloadWeekStart(now);
      const weekEnd = weekStart + workloadWeekMs;
      const overdue = Boolean(keyword.match(overduePattern));
      const thisWeek = Boolean(keyword.match(weekPattern));
      const followUp = !!previousQuestion && (followUpPattern.test(keyword) || /\b(it|its|the same)\b/u.test(keyword));
      const priorProjectQuestion = followUp && projectFactTopics(previousQuestion, project.name).length > 0;
      const projectDeadline = /\b(project deadline|project due date|project end date|deadline of (this|the) project|moc deadline|han chot du an|han du an|du an (nay )?(ket thuc|den han))\b/u.test(keyword)
        || priorProjectQuestion && /\b(deadline|due date|han chot)\b/u.test(keyword) && !/\b(task|viec|event|su kien)\b/u.test(keyword);
      const calendarWords = /\b(calendar|events?|meetings?|appointments?|lich|su kien|cuoc hop|buoi hop)\b/u.test(keyword);
      const upcoming = /\b(next|upcoming|sap toi|tiep theo|sap dien ra)\b/u.test(keyword);
      const calendarOnly = !overdue && (projectDeadline || calendarWords && (thisWeek || upcoming));
      const tasksOnly = !calendarOnly && (overdue || thisWeek && /\b(tasks?|viec|due|deadline)\b/u.test(keyword));
      const thisWeekRange = thisWeek ? { $gte: new Date(weekStart), $lt: new Date(weekEnd) } : {};
      const dueAt = { ...thisWeekRange, ...(overdue && { $lt: new Date(now) }) };
      const eventStart = {
        ...thisWeekRange,
        ...((upcoming || projectDeadline && !thisWeek) && { $gte: new Date(now) }),
      };
      const { tasks, events, posts, records, files, messages, channelIds } = await loadProjectAnswerRecords(access, userId, language, {
        keyword, searchConversations: !tasksOnly && !calendarOnly, sortTasksByDue: overdue, sortEventsByStart: calendarOnly,
        taskProjects: calendarOnly ? undefined : await workProjectScopes(access, userId),
        taskFilter: calendarOnly ? null : { ...(overdue && { status: { $ne: "done" } }), ...(tasksOnly && { dueAt }) },
        eventFilter: tasksOnly ? null : { ...(projectDeadline && { kind: "project_deadline" }), ...(Object.keys(eventStart).length && { startsAt: eventStart }) },
      });
      const refersBack = followUp && (/\b(it|its|that (task|event)|the same|viec do|su kien do)\b/u.test(keyword) ||
        /^(and|con|va|the|vay) (the )?(deadline|due date|status|assignee|location|han|han chot|trang thai|dia diem)[?.! ]*$/u.test(keyword));
      const namedTask = mentionedRecord(tasks, keyword) ?? (refersBack ? mentionedRecord(tasks, previousQuestion) : undefined);
      if (namedTask) {
        const asksDeadline = /\b(due|deadline|han chot|den han|han cua)\b/u.test(keyword) || refersBack && /\bhan\b/u.test(keyword);
        const asksStart = /\b(start|starts|starting|bat dau|khoi dong)\b/u.test(keyword) &&
          /\b(when|luc nao|khi nao|bao gio)\b/u.test(keyword);
        const asksAssignee = /\b(assignee|assigned to|who.*(assigned|working|responsible)|ai.*(lam|phu trach|duoc giao)|nguoi thuc hien)\b/u.test(keyword);
        const asksStatus = /\b(status|done|complete(d)?|trang thai|hoan thanh|xong chua)\b/u.test(keyword);
        const facts = [
          asksStart && (namedTask.startsAt
            ? t(`Bắt đầu: ${answerDate(namedTask.startsAt, language, true)} (giờ Việt Nam).`,
                `Starts: ${answerDate(namedTask.startsAt, language, true)} (Vietnam time).`)
            : t("Công việc này chưa có giờ bắt đầu.", "This task has no scheduled start.")),
          asksDeadline && (namedTask.dueAt
            ? t(`Hạn chót: ${answerDate(namedTask.dueAt, language, true)} (giờ Việt Nam).`,
                `Due: ${answerDate(namedTask.dueAt, language, true)} (Vietnam time).`)
            : t("Công việc này chưa có hạn chót.", "This task has no due date yet.")),
          asksAssignee && (namedTask.assignee && "name" in namedTask.assignee
            ? t(`Người thực hiện: ${namedTask.assignee.name}.`, `Assignee: ${namedTask.assignee.name}.`)
            : t("Công việc này chưa được phân công.", "This task is unassigned.")),
          asksStatus && `${t("Trạng thái", "Status")}: ${taskLabels[namedTask.status][language]}.`,
        ].filter(Boolean);
        const source = records.find((record) => record.kind === "task" && record.id === idOf(namedTask._id));
        if (facts.length && source) {
          reply({ answer: `${source.title}\n\n${facts.join("\n")} [1]`, generation: "summary", sources: [source] });
          return;
        }
      }
      const namedEvent = !namedTask && (mentionedRecord(events, keyword) ?? (refersBack ? mentionedRecord(events, previousQuestion) : undefined));
      if (namedEvent && /\b(when|where|location|details|khi nao|luc nao|bao gio|o dau|dia diem|chi tiet)\b/u.test(keyword)) {
        const source = records.find((record) => record.kind === "event" && record.id === idOf(namedEvent._id))!;
        const starts = answerDate(namedEvent.startsAt, language, !namedEvent.allDay);
        const location = namedEvent.location
          ? t(`Địa điểm: ${namedEvent.location}.`, `Location: ${namedEvent.location}.`)
          : t("Sự kiện chưa có địa điểm trong Lịch.", "There is no location set for this event.");
        const note = namedEvent.note ? t(`Ghi chú: ${namedEvent.note}`, `Note: ${namedEvent.note}`) : "";
        const answer = [namedEvent.title, t(`Bắt đầu: ${starts} (giờ Việt Nam).`, `Starts: ${starts} (Vietnam time).`), location, note].filter(Boolean).join("\n");
        reply({ answer: `${answer} [1]`, generation: "summary", sources: [source] });
        return;
      }
      const file = /\b(files?|tep|tai lieu|attachments?|documents?|quote|quotation|bao gia)\b/u.test(keyword);
      const fileLookup = file && /\b(find|locate|where|link|send me|tim|o dau|nam o dau|gui giup)\b/u.test(keyword);
      const fileDates = new Map([
        ...files.map((row) => [idOf(row._id), Number(row.createdAt)] as const),
        ...messages.filter((row) => row.attachments.length).map((row) => [idOf(row._id), row.timestamp] as const),
      ]);
      const searchable = fileLookup ? records.filter((source) =>
        fileDates.has(source.id) && (!channelIds.length || source.kind === "message"),
      ) : records;
      const query = keyword.replace(overduePattern, " ").replace(weekPattern, " ");
      const priorQuery = followUp ? normalizeQuestion(previousQuestion) : "";
      const plainOverdue = overdue && !searchTerms(query).length && !followUp;
      const options = { file, includeUnmatched: plainOverdue || calendarOnly || tasksOnly && !searchTerms(query).length };
      let sources = rankProjectSources(searchable, query, { ...options, alternate: priorQuery });
      if (!sources.length && searchable.length && searchTerms(query).length) {
        const alternate = await alternateSearchTerms(followUp ? `${previousQuestion}\n${question}` : question);
        if (alternate) sources = rankProjectSources(searchable, query, { ...options, alternate });
      }
      if (fileLookup && sources.length) {
        const latest = /\b(latest|newest|moi nhat|gan nhat)\b/u.test(keyword);
        if (latest) sources = [...sources].sort((a, b) => (fileDates.get(b.id) || 0) - (fileDates.get(a.id) || 0)).slice(0, 1);
        const heading = latest ? t("Tệp phù hợp mới nhất tìm được", "Newest matching file found") : t("Tệp phù hợp", "Matching files");
        const answer = [heading, ...sources.map((source, index) => `• ${source.title} [${index + 1}]`)].join("\n");
        reply({ answer, generation: "summary", sources });
        return;
      }
      if (fileLookup && !sources.length) {
        reply({ generation: "no_sources", sources: [], answer: t(
          "Không tìm thấy tệp phù hợp trong dữ liệu dự án đã tra. Bạn có thể bổ sung tên tệp hoặc kênh chia sẻ.",
          "No matching file was found in the project data searched. Try adding the file name or the channel where it was shared.",
        ) });
        return;
      }
      if (plainOverdue || calendarOnly) {
        if (projectDeadline && !thisWeek && !/\b(all|list|cac|danh sach)\b/u.test(keyword)) sources = sources.slice(0, 1);
        const heading = plainOverdue
          ? thisWeek ? t("Công việc quá hạn trong tuần này", "Overdue tasks due this week") : t("Công việc quá hạn trong dự án", "Overdue tasks in this project")
          : projectDeadline ? t("Mốc deadline dự án", "Project deadlines") : t("Lịch dự án", "Project calendar");
        const none = plainOverdue
          ? thisWeek ? t("Không có công việc quá hạn trong số các việc đến hạn tuần này.", "There are no overdue tasks due this week.")
            : t("Dự án này không có công việc quá hạn.", "There are no overdue tasks in this project.")
          : projectDeadline ? t("Lịch dự án chưa có mốc deadline phù hợp.", "There are no matching project deadlines on the calendar.")
            : t("Lịch dự án chưa có sự kiện trong khoảng thời gian này.", "The project has no calendar events in this period.");
        const answer = sources.length === 0 ? none : [
          heading, ...sources.map((source, index) => `• ${source.title}${calendarOnly ? ` — ${source.excerpt}` : ""} [${index + 1}]`),
        ].join("\n");
        reply({ answer, generation: "summary", sources });
        return;
      }
      const result = await answerWithModel(question, history, sources, language);
      const namedPost = mentionedRecord(posts, question) ?? (refersBack ? mentionedRecord(posts, previousQuestion) : undefined);
      const postSource = namedPost && sources.find((source) => source.kind === "post" && source.id === idOf(namedPost._id));
      if (!result.answer && postSource?.excerpt) {
        const heading = t(`Đoạn trích từ “${postSource.title}”`, `Excerpt from “${postSource.title}”`);
        reply({ answer: `${heading}\n\n${postSource.excerpt} [1]`, generation: "summary", sources: [postSource] });
        return;
      }
      if (!result.answer && (result.generation === "no_sources" || result.generation === "sources_only")) {
        reply({ ...result, answer: result.sources.length ? t(
          "Mình tìm thấy các nguồn bên dưới nhưng chưa đủ căn cứ để xác nhận câu trả lời.",
          "I found the sources below, but they do not establish a definite answer.",
        ) : t(
          "Bạn muốn thao tác gì trong DayMate, hay đang tìm thông tin trong dự án? Cho mình biết tên tính năng, tên mục cần tìm hoặc một mốc thời gian nhé.",
          "Are you trying to use a DayMate feature or find something in this project? Tell me the feature, item name, or time frame you have in mind.",
        ) });
        return;
      }
      reply(result);
    }
  };
  app.post("/projects/:projectId/answers", answer);
  app.post("/assistant/answers", answer);
}
