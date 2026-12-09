import { z } from "zod";
import { date, objectId } from "../http/validation.ts";
import { taskDependencyTypes, taskWorkflowStatuses } from "../../shared/taskDependencyProgress.ts";
import { maxTaskEstimateMinutes } from "../../shared/projectWorkload.ts";

const taskDependencyInput = z.object({
  predecessorId: objectId.transform((id) => id.toLowerCase()),
  type: z.enum(taskDependencyTypes),
  lagMinutes: z.number().int().safe().default(0),
}).strict();

export const taskFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().max(3000).default(""),
  assignee: objectId.nullable().optional(),
  startsAt: date.nullable().optional(),
  dueAt: date.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(maxTaskEstimateMinutes).nullable().optional(),
  dependencies: z.array(taskDependencyInput).optional(),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
};
export const validTaskWindow = (value: {
  startsAt?: string | null;
  dueAt?: string | null;
}) =>
  !value.startsAt ||
  !value.dueAt ||
  Date.parse(value.startsAt) < Date.parse(value.dueAt);
export const taskInput = z
  .object(taskFields)
  .strict()
  .refine(validTaskWindow, "task start must be before due date");
const taskPatchFields = z
  .object(taskFields)
  .partial()
  .extend({ version: z.number().int().positive() });
const overrides = z.array(z.object({ taskId: objectId.transform((id) => id.toLowerCase()), startsAt: date, dueAt: date }).strict())
  .max(200)
  .refine((rows) => new Set(rows.map((row) => row.taskId)).size === rows.length, "Mỗi công việc chỉ có một lịch sửa tay.")
  .optional();
export const taskPatchInput = taskPatchFields
  .extend({ status: z.enum(taskWorkflowStatuses).optional(), workflowNote: z.string().trim().max(2000).optional(),
    scheduleToken: z.string().regex(/^[a-f0-9]{64}$/).optional(), overrides, acceptScheduleConflicts: z.boolean().optional() })
  .strict()
  .refine(validTaskWindow, "task start must be before due date");
export const taskScheduleInput = taskPatchFields.omit({ status: true })
  .extend({ overrides })
  .strict()
  .refine(validTaskWindow, "task start must be before due date");
