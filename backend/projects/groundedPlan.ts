import { z } from "zod/v4";
import { z as legacyZod } from "zod";
import { agendaPeriods } from "./answerAgenda.ts";
import { projectFactFields } from "./answerFacts.ts";
import { workPeriods, workStates } from "./answerWork.ts";
import { taskWorkflowStatuses } from "../../shared/taskDependencyProgress.ts";
import { taskFields } from "../tasks/schemas.ts";
import { insightTopics } from "./assistantInsights.ts";

const scope = z.string().trim().min(1).max(130);
const date = z.string().date();
const text = z.string().trim().min(1).max(180);
const scoped = { scope: scope.optional() };
export const planStep = z.discriminatedUnion("op", [
  z.object({ op: z.literal("insight"), ...scoped, topic: z.enum(insightTopics), week: z.enum(["current", "next"]).optional() }).strict(),
  z.object({ op: z.literal("help"), guide: text, ...scoped }).strict(),
  z.object({ op: z.literal("projects"), query: text.optional() }).strict(),
  z.object({ op: z.literal("project"), ...scoped, fields: z.array(z.enum(projectFactFields)).min(1).max(7) }).strict(),
  z.object({ op: z.literal("work"), ...scoped, assignee: text.nullable().optional(),
    assigneeRole: z.literal("project_leader").optional(),
    status: z.enum(workStates).default("any"), period: z.enum(workPeriods).default("any") }).strict(),
  z.object({ op: z.literal("agenda"), period: z.enum(agendaPeriods), filter: z.enum(["all", "events", "tasks", "google"]) }).strict(),
  z.object({ op: z.literal("account"), field: z.enum(["contacts", "invitations", "notifications", "google", "device_reminders", "approval_history"]) }).strict(),
  z.object({ op: z.literal("draft_task"), title: z.string(), description: z.string().optional() }).strict(),
  z.object({ op: z.literal("records"), ...scoped, kind: z.enum(["task", "event", "post", "file", "message", "link"]),
    query: z.string().trim().max(180).default(""), from: date.optional(), through: date.optional(),
    by: text.optional(), channel: text.optional(), latest: z.boolean().optional(),
    status: z.enum([...taskWorkflowStatuses, "overdue"]).optional(),
    dateField: z.enum(["due", "start", "updated", "completed"]).optional() }).strict(),
]);

export const assistantPlan = z.object({
  steps: z.array(z.record(z.string(), z.unknown())).max(4),
  followup: z.boolean().default(false),
  language: z.enum(["vi", "en"]).optional(),
}).strict();
export type PlanStep = z.infer<typeof planStep>;

export function parsePlanStep(step: Record<string, unknown>) {
  const properties = Object.entries(step).filter(([key, value]) =>
    value !== null || step.op === "work" && key === "assignee");
  const parsed = planStep.safeParse(Object.fromEntries(properties));
  if (parsed.success && parsed.data.op === "draft_task") {
    const draft = zDraft.safeParse(parsed.data);
    if (draft.success) return { success: true as const, data: { op: "draft_task" as const, ...draft.data } };
    return { success: false as const };
  }
  return parsed;
}

const zDraft = legacyZod.object({ title: taskFields.title, description: taskFields.description });

// Groq's strict mode needs closed objects with required keys. Represent each optional tool parameter as nullable.
const wireOperations = planStep.options.map((option) => {
  const schema = z.toJSONSchema(option, { target: "draft-7", io: "input" });
  const required = new Set(schema.required);
  const properties = Object.fromEntries(Object.entries(schema.properties ?? {}).map(([name, property]) => {
    if (typeof property === "boolean") return [name, property];
    const nullable = !required.has(name) || !!property.anyOf;
    const constraint = property.anyOf?.find((variant) => typeof variant !== "boolean" && variant.type !== "null") ?? property;
    if (typeof constraint === "boolean") return [name, constraint];
    const { type, enum: values, const: literal, items } = constraint;
    const options = values ?? (literal === undefined ? null : [literal]);
    return [name, {
      type: nullable ? [type, "null"] : type,
      ...(options && { enum: nullable ? [...options, null] : options }),
      ...(items && { items }),
    }];
  }));
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
});

export const makePlanFormat = (allowDrafts: boolean) => ({
  type: "json_schema", json_schema: {
    name: "daymate_read_plan", strict: true, schema: {
      type: "object", additionalProperties: false, required: ["steps", "followup", "language"], properties: {
        steps: { type: "array", items: { anyOf: allowDrafts ? wireOperations :
          wireOperations.filter((_, index) => planStep.options[index].shape.op.value !== "draft_task") }, maxItems: 4 },
        followup: { type: "boolean" }, language: { type: "string", enum: ["vi", "en"] },
      },
    },
  },
} as const);
export const strictPlanFormat = makePlanFormat(true);
export const readOnlyPlanFormat = makePlanFormat(false);
