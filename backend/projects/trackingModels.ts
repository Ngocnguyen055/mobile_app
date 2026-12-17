import mongoose, { Schema, type ClientSession } from "mongoose";
import { activityKinds, maxWorkLogMinutes, type ActivityKind } from "../../shared/projectTracking.ts";
import type { TaskWorkflowStatus } from "../../shared/taskDependencyProgress.ts";

const activitySchema = new Schema({
  project: { type: Schema.Types.ObjectId, required: true, ref: "Project" },
  actor: { type: Schema.Types.ObjectId, required: true, ref: "User" },
  kind: { type: String, required: true, enum: activityKinds },
  taskId: Schema.Types.ObjectId,
  title: String,
  fromStatus: String,
  toStatus: String,
  assignee: { type: Schema.Types.ObjectId, ref: "User" },
  fromDue: Date,
  toDue: Date,
  movedCount: Number,
  minutes: Number,
  previousCapacity: Number,
  capacity: Number,
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });
activitySchema.index({ project: 1, _id: -1 });
activitySchema.index({ project: 1, kind: 1, _id: -1 });

const workLogSchema = new Schema({
  project: { type: Schema.Types.ObjectId, required: true, ref: "Project" },
  task: { type: Schema.Types.ObjectId, required: true, ref: "Task" },
  actor: { type: Schema.Types.ObjectId, required: true, ref: "User" },
  requestId: { type: String, required: true },
  minutes: { type: Number, required: true, min: 1, max: maxWorkLogMinutes },
  note: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  removedAt: Date,
}, { versionKey: false });
workLogSchema.index({ project: 1, task: 1, removedAt: 1, _id: -1 });
workLogSchema.index({ task: 1, actor: 1, requestId: 1 }, { unique: true });

export const ProjectActivity = mongoose.model("ProjectActivity", activitySchema);
export const TaskWorkLog = mongoose.model("TaskWorkLog", workLogSchema);

export function recordActivity(project: string, actor: string, kind: ActivityKind, session: ClientSession, detail: {
  taskId?: string; title?: string; fromStatus?: TaskWorkflowStatus; toStatus?: TaskWorkflowStatus;
  assignee?: string | null; fromDue?: Date | null; toDue?: Date | null; movedCount?: number;
  minutes?: number; previousCapacity?: number | null; capacity?: number | null;
} = {}) {
  return ProjectActivity.create([{ project, actor, kind, ...detail }], { session });
}
