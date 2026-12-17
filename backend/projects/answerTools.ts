import { isProjectGroup } from "../../shared/projectHierarchy.ts";
import { z } from "zod";
import { Task, User } from "../models.ts";
import { idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import { taskWorkflowStatuses } from "../../shared/taskDependencyProgress.ts";
import { taskFields } from "../tasks/schemas.ts";
import type { ProjectAnswer, ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { getProjectFacts, normalizeQuestion, projectFactFields, type AnswerLanguage } from "./answerFacts.ts";
import { projectViewerContext } from "./answerAccess.ts";
import { loadProjectAnswerRecords } from "./answerRecords.ts";
import { projectContentPattern, rankProjectSources } from "./answerSearch.ts";
import { dayMateHelpSource, findDayMateGuides } from "./dayMateHelp.ts";
import { readWorkReport, taskScopeFilter, workPeriods, workProjectScopes, workStates } from "./answerWork.ts";
import { agendaPeriods, answerAgenda } from "./answerAgenda.ts";

const kinds = ["all", "task", "event", "post", "file", "message"] as const;
const states = [...taskWorkflowStatuses, "overdue"] as const;
const dateInput = z.string().date().nullable();
const taskDates = { due: "dueAt", start: "startsAt", updated: "updatedAt", completed: "completedAt" } as const;
const taskDateNames = ["due", "start", "updated", "completed"] as const;
const factInput = z.object({ fields: z.array(z.enum(projectFactFields)).min(1).max(7) }).strict();
const searchInput = z.object({
  kind: z.enum(kinds), query: z.string().trim().max(180),
  status: z.enum(states).nullable(), assignee: z.string().trim().min(1).max(100).nullable(),
  from: dateInput, through: dateInput, date_field: z.enum(taskDateNames).nullable(),
}).strict().refine((input) => !(input.from && input.through && input.from > input.through));
const draftInput = z.object({ title: taskFields.title, description: taskFields.description }).strict();
const helpInput = z.object({ query: z.string().trim().min(2).max(180) }).strict();
const workInput = z.object({
  assignee: z.string().trim().min(1).max(100).nullable(),
  status: z.enum(workStates), period: z.enum(workPeriods),
}).strict();
const agendaInput = z.object({ period: z.enum(agendaPeriods) }).strict();
const nullableString = { type: ["string", "null"] };
const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: "function" as const, name, description, strict: true,
  parameters: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
});

const readFacts = tool("read_project", "Read facts from the current DayMate project. Use viewerAccess for the logged-in user's role and effective permissions, even for indirect questions about what they can do. Use memberCount for headcount, overview for purpose, members for the roster, progress for totals, and children for subprojects the user may open.", {
  fields: { type: "array", items: { type: "string", enum: projectFactFields } },
});
const search = tool("search_project", "Read tasks, project calendar, visible posts/comments, file names or project channel messages. query is short search terms in the source's language, or empty for a recent list. status and assignee apply to tasks only. Use assignee 'me' for the current user. Dates are inclusive YYYY-MM-DD in Vietnam time. date_field applies only to tasks and defaults to due. For progress this week, use completed or updated as appropriate; events use their start date. Pass null for unused filters.", {
  kind: { type: "string", enum: kinds }, query: { type: "string" },
  status: { type: ["string", "null"], enum: [...states, null] }, assignee: nullableString,
  from: nullableString, through: nullableString, date_field: { type: ["string", "null"], enum: [...taskDateNames, null] },
});
const draft = tool("prepare_task_draft", "Prepare a task title and description only when the user asks to create or draft a new task. It opens the DayMate task form for the user to review and save. This does not create or assign any task.", {
  title: { type: "string" }, description: { type: "string" },
});
const help = tool("search_daymate_help", "Find verified instructions for using DayMate. Pass a matching guide ID from the guide index, or use a short feature name or synonym. Resolve follow-up references from the conversation. This searches application guides, not records in the current project.", {
  query: { type: "string" },
});
const work = tool("read_work", "Answer assignment, workload, member role and per-person task questions from live DayMate data. Use assignee 'me' for questions about the logged-in user's assignments, a name for a specific member, or null for a team roster with roles and task counts. For a program this includes its accessible subprojects. In app-wide scope only 'me' is allowed. Use status 'any' and period 'any' unless the user requests a filter.", {
  assignee: nullableString, status: { type: "string", enum: workStates }, period: { type: "string", enum: workPeriods },
});
const agenda = tool("read_agenda", "Read the logged-in user's DayMate calendar for the given period. It includes their events, accessible project events, Google Calendar entries available in DayMate, and scheduled assignments. Use this for their schedule, meetings, and what's coming up. Do not use for app instructions.", {
  period: { type: "string", enum: agendaPeriods },
});

type FactEvidence = ProjectAnswerSource & { text: string };
type ToolResult = { evidence?: FactEvidence[]; taskDraft?: ProjectAnswer["taskDraft"]; data?: object; verifiedAnswer?: ProjectAnswer };
const evidence = (source: ProjectAnswerSource, text = source.excerpt): FactEvidence => ({ ...source, text });

export function projectAssistantTools(access: ProjectAccess | null, userId: string, language: AnswerLanguage, now: Date, googleEnabled = false, allowDrafts = true) {
  const canDraft = allowDrafts && access && !access.archived && access.permissions.manageProject && !isProjectGroup(access.project);
  let taskScopes: ReturnType<typeof workProjectScopes> | undefined;

  return {
    definitions: [work, help, ...(access ? [readFacts, search] : [agenda]), ...(canDraft ? [draft] : [])],
    async run(name: string, args: unknown): Promise<ToolResult> {
      if (name === work.name) {
        const parsed = workInput.safeParse(args);
        if (!parsed.success) return { data: { error: "Invalid DayMate work query." } };
        const report = await readWorkReport(access, userId, parsed.data, language, now);
        return report ? { verifiedAnswer: report } : { data: { error: "Select an accessible project or give a unique member name." } };
      }
      if (!access && name === agenda.name) {
        const parsed = agendaInput.safeParse(args);
        return parsed.success
          ? { verifiedAnswer: await answerAgenda(userId, parsed.data.period, language, googleEnabled, now) }
          : { data: { error: "Invalid calendar period." } };
      }
      if (name === help.name) {
        const parsed = helpInput.safeParse(args);
        if (!parsed.success) return { data: { error: "Invalid DayMate help query." } };
        return {
          evidence: findDayMateGuides(parsed.data.query).map((guide) =>
            evidence(dayMateHelpSource(guide, language), guide[language].steps.join("\n"))),
        };
      }
      if (!access) return { data: { error: "Select an accessible project to read project records." } };
      if (name === readFacts.name) {
        const parsed = factInput.safeParse(args);
        if (!parsed.success) return { data: { error: "Invalid project fields." } };
        const fields = [...new Set(parsed.data.fields)];
        const facts = await getProjectFacts(access, userId, language, fields);
        return {
          evidence: facts.map(({ answer, source }, index) => evidence(source, `${fields[index]}: ${answer}`)),
          data: { currentProjectOnly: true, ...(fields.includes("viewerAccess") && { viewer: projectViewerContext(access, userId) }) },
        };
      }
      if (name === draft.name && canDraft) {
        const parsed = draftInput.safeParse(args);
        return parsed.success
          ? { taskDraft: parsed.data, data: { draftReadyForUserReview: true, saved: false } }
          : { data: { error: "Invalid task title or description." } };
      }
      if (name !== search.name) return { data: { error: "Tool unavailable." } };
      const parsed = searchInput.safeParse(args);
      if (!parsed.success) return { data: { error: "Invalid search arguments." } };
      const { kind, query, status, assignee, from, through, date_field } = parsed.data;
      if (kind !== "task" && (status || assignee || date_field) || !["task", "event"].includes(kind) && (from || through))
        return { data: { error: "Use task or event search for filters." } };
      const scopes = kind === "task" || kind === "all" ? await (taskScopes ??= workProjectScopes(access, userId)) : [];
      const taskScope = taskScopeFilter(scopes);
      let assigneeId: string | undefined;
      if (assignee) {
        if (normalizeQuestion(assignee) === "me") assigneeId = userId;
        else {
          const roster = await User.find({ _id: { $in: [...new Set(scopes.flatMap(projectMemberIds))] } }).select("name").lean();
          const sameName = roster.filter((row) => normalizeQuestion(row.name) === normalizeQuestion(assignee));
          if (sameName.length !== 1) return { data: { error: "The assignee name did not resolve to one current project member." } };
          assigneeId = idOf(sameName[0]._id);
        }
      }
      const start = from ? new Date(`${from}T00:00:00+07:00`) : undefined;
      const end = through ? new Date(`${through}T23:59:59.999+07:00`) : undefined;
      const timeFilter = { ...(start && { $gte: start }), ...(end && { $lte: end }) };
      const dateField = taskDates[date_field ?? "due"];
      const temporalTaskFilter = {
        ...(Object.keys(timeFilter).length && { [dateField]: timeFilter }),
        ...(status === "overdue" && { dueAt: { ...(dateField === "dueAt" && timeFilter), $lt: now } }),
      };
      const taskFilter = (kind === "task" || kind === "all") ? {
        ...(assigneeId && { assignee: assigneeId }),
        ...(status && { status: status === "overdue" ? { $ne: "done" } : status }),
        ...temporalTaskFilter,
      } : null;
      const [results, count] = await Promise.all([
        loadProjectAnswerRecords(access, userId, language, {
          keyword: normalizeQuestion(query), taskFilter,
          taskProjects: scopes,
          eventFilter: (kind === "event" || kind === "all") ? (start || end ? { startsAt: timeFilter } : {}) : null,
          searchConversations: ["all", "post", "file", "message"].includes(kind),
          conversationKind: kind === "post" || kind === "file" || kind === "message" ? kind : undefined,
          contentPattern: projectContentPattern(query),
          sortTasksByDue: !!status || !!start || !!end, sortEventsByStart: !!start || !!end,
        }),
        kind === "task" && !query ? Task.countDocuments({ ...taskScope, ...taskFilter }) : undefined,
      ]);
      const records = results.records.filter((source) => kind === "all" || kind === source.kind ||
        kind === "file" && source.kind === "message" && source.title.includes(" · #"));
      const sources = rankProjectSources(records, query, { file: kind === "file", includeUnmatched: !query }).slice(0, 6);
      const data = { returned: sources.length, count: count ?? null, recordsMayBeLimited: true, taskScope: scopes.map((project) => project.name) };
      const criteria = { status, assignee, from, through, date_field };
      const totals = count === undefined ? [] : [evidence({
        kind: "project", id: idOf(access.project._id), title: access.project.name, projectTab: "progress",
        excerpt: language === "en" ? `${count} tasks match the filters.` : `Có ${count} công việc khớp bộ lọc.`,
      }, `Task count: ${count}. Searched task scope: ${scopes.map((project) => project.name).join(", ")}. Applied task filters: ${JSON.stringify(criteria)}.`)];
      return { evidence: [...totals, ...sources.map((source) => evidence(source))], data };
    },
  };
}
