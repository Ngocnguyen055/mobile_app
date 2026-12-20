import mongoose, { Schema } from "mongoose";
import { randomUUID } from "node:crypto";
import { assistantLevels } from "../shared/assistantAccess.ts";
import { taskDependencyTypes, taskWorkflowStatuses as taskStatuses } from "../shared/taskDependencyProgress.ts";
import { defaultTaskPriority, maxTaskChecklistTitle, taskPriorities } from "../shared/taskDetails.ts";

const activeSessionSchema = new Schema({
  id: { type: String, required: true },
  deviceId: { type: String, required: true },
  expiresAt: { type: Date, required: true },
}, { _id: false });

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    activeSession: { type: activeSessionSchema, select: false },
    assistantLevel: { type: String, enum: assistantLevels, default: "guide", select: false },
    assistantDirect: { type: Boolean, default: false, select: false },
  },
  { timestamps: true },
);
const projectSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: [{ type: Schema.Types.ObjectId, ref: "User" }],
    reviewRequired: { type: Boolean, default: false },
    allowCrossProjectLinks: { type: Boolean, default: false },
    kind: {
      type: String,
      enum: ["independent", "hierarchical"],
      default: "independent",
    },
    parentProject: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    manager: { type: Schema.Types.ObjectId, ref: "User", default: null },
    archived: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    version: { type: Number, default: 1 },
    plannedHours: { type: Number, default: 0 },
    actualHours: { type: Number, default: 0 },
    workloadCapacity: { type: Map, of: Number },
    plannedBudget: { type: Number, default: 0 },
    spentBudget: { type: Number, default: 0 },
    currency: { type: String, default: "VND" },
    chatGroupId: { type: String, default: randomUUID },
    chatRevision: { type: Number, default: 1 },
  },
  { timestamps: true },
);
projectSchema.index({ parentProject: 1, archived: 1 });
projectSchema.index({ owner: 1, deletedAt: 1 });
projectSchema.index({ members: 1 });
projectSchema.index({ chatGroupId: 1 }, { unique: true, sparse: true });
const projectMemberSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    permissionOverrides: {
      manageTasks: Boolean,
      moderate: Boolean,
      manageResources: Boolean,
      inviteMembers: Boolean,
      leaveProject: Boolean,
      deleteEvents: Boolean,
      manageChannels: Boolean,
      pinMessages: Boolean,
      manageWorkload: Boolean,
    },
    role: {
      type: String,
      enum: ["OWNER", "MEMBER", "DIRECTOR", "MANAGER", "EMPLOYEE"],
      required: true,
    },
  },
  { timestamps: true, collection: "project_members" },
);
projectMemberSchema.index({ project: 1, user: 1 }, { unique: true });
projectMemberSchema.index({ user: 1, project: 1 });
const projectInvitationSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true },
  invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["member", "manager"], default: "member" },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, collection: "project_invitations" });
projectInvitationSchema.index({ project: 1, recipient: 1 }, { unique: true });
projectInvitationSchema.index({ recipient: 1, expiresAt: 1 });
projectInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const chatGroupSchema = new Schema(
  {
    groupId: { type: String, required: true, default: randomUUID },
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "chat_groups" },
);
chatGroupSchema.index({ groupId: 1 }, { unique: true });
chatGroupSchema.index({ project: 1, deletedAt: 1, createdAt: 1 });
export { taskWorkflowStatuses as taskStatuses } from "../shared/taskDependencyProgress.ts";
export type TaskStatus = (typeof taskStatuses)[number];

const taskDependencySchema = new Schema(
  {
    predecessorId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
    type: { type: String, enum: taskDependencyTypes, required: true },
    lagMinutes: { type: Number, default: 0, validate: Number.isSafeInteger },
  },
  { _id: false },
);

const taskChecklistSchema = new Schema({
  title: { type: String, required: true, maxlength: maxTaskChecklistTitle },
  done: { type: Boolean, required: true },
}, { _id: false });

const taskSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    assignee: { type: Schema.Types.ObjectId, ref: "User" },
    startsAt: Date,
    dueAt: Date,
    estimatedMinutes: Number,
    priority: { type: String, enum: taskPriorities, default: defaultTaskPriority },
    checklist: { type: [taskChecklistSchema], default: [] },
    startedAt: Date,
    completedAt: Date,
    submission: String,
    reviewNote: String,
    dependencies: { type: [taskDependencySchema], default: [] },
    status: { type: String, enum: taskStatuses, default: "todo" },
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);
taskSchema.pre("validate", function () {
  if (this.startsAt && this.dueAt && +this.startsAt >= +this.dueAt)
    this.invalidate("startsAt", "task start must be before due date");
});
const scheduleWindowSchema = new Schema({ startsAt: Date, dueAt: Date }, { _id: false });
const scheduleBaselineTaskSchema = new Schema({
  taskId: { type: Schema.Types.ObjectId, required: true },
  title: { type: String, required: true },
  startsAt: Date,
  dueAt: Date,
}, { _id: false });
const scheduleBaselineSchema = new Schema({
  _id: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  capturedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  capturedAt: { type: Date, required: true },
  tasks: { type: [scheduleBaselineTaskSchema], required: true },
});
const scheduleRevisionTaskSchema = new Schema({
  taskId: { type: Schema.Types.ObjectId, required: true },
  title: { type: String, required: true },
  before: { type: scheduleWindowSchema, required: true },
  after: { type: scheduleWindowSchema, required: true },
  mode: { type: String, required: true, enum: ["root", "manual", "automatic"] },
}, { _id: false });
const scheduleRevisionLinkSchema = new Schema({
  predecessorId: { type: Schema.Types.ObjectId, required: true },
  title: { type: String, required: true },
  type: { type: String, enum: taskDependencyTypes, required: true },
  lagMinutes: { type: Number, required: true },
}, { _id: false });
const scheduleRevisionSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
  taskTitle: { type: String, required: true },
  finishBefore: Date,
  finishAfter: Date,
  changes: { type: [scheduleRevisionTaskSchema], required: true },
  linksAdded: [scheduleRevisionLinkSchema],
  linksRemoved: [scheduleRevisionLinkSchema],
  conflictCount: { type: Number, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
scheduleRevisionSchema.index({ project: 1, _id: -1 });
const eventSchema = new Schema(
  {
    requestId: { type: String, select: false },
    project: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    title: { type: String, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    note: { type: String, default: "" },
    location: String,
    allDay: { type: Boolean, default: false },
    kind: { type: String, enum: ["event", "project_deadline"] },
    reminderOffsets: {
      type: [
        {
          type: Number,
          enum: [604800000, 86400000, 3600000, 1800000, 300000, 0],
        },
      ],
      default: [],
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
taskSchema.index({ assignee: 1, dueAt: 1 });
taskSchema.index({ project: 1, "dependencies.predecessorId": 1 });
eventSchema.index({ project: 1, startsAt: 1, endsAt: 1 });
eventSchema.index({ createdBy: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: "string" } } });
eventSchema.index({ kind: 1, startsAt: 1 });
eventSchema.index({ createdBy: 1, startsAt: 1, endsAt: 1 });
const discussionSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    hidden: { type: Boolean, default: false },
    revision: { type: Number, default: 1 },
    attachments: [{ type: Schema.Types.ObjectId, ref: "Document" }],
  },
  { timestamps: true },
);
const documentSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    uploader: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    mime: { type: String, required: true },
    size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
    gridFsFileId: { type: Schema.Types.ObjectId, default: null },
    // Kept for reading attachments created before the GridFS migration.
    data: { type: Buffer, default: null, select: false },
    post: { type: Schema.Types.ObjectId, ref: "Discussion", default: null },
  },
  { timestamps: true },
);
documentSchema.pre("validate", function () {
  if (!this.gridFsFileId && !this.data)
    this.invalidate("gridFsFileId", "document content is required");
});
const commentSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: "Discussion", required: true },
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true },
    revision: { type: Number, default: 1 },
  },
  { timestamps: true, collection: "comments" },
);
commentSchema.index({ post: 1, createdAt: 1 });
const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actor: { type: Schema.Types.ObjectId, ref: "User", default: null },
    project: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    entityId: String,
    taskStatus: { type: String, enum: taskStatuses },
    dedupeKey: String,
    readAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "notifications" },
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index(
  { user: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } },
);
const userBlockSchema = new Schema(
  {
    blocker: { type: Schema.Types.ObjectId, ref: "User", required: true },
    blocked: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "user_blocks" },
);
userBlockSchema.index({ blocker: 1, blocked: 1 }, { unique: true });
userBlockSchema.index({ blocked: 1, blocker: 1 });
userBlockSchema.pre("validate", function () {
  if (String(this.blocker) === String(this.blocked))
    this.invalidate("blocked", "a user cannot block themselves");
});
const chatAttachmentSchema = new Schema(
  {
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiver: { type: Schema.Types.ObjectId, ref: "User", default: null },
    groupId: { type: String, default: null },
    project: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    name: { type: String, required: true, maxlength: 160 },
    mime: { type: String, required: true, maxlength: 120 },
    size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
    gridFsFileId: { type: Schema.Types.ObjectId, default: null },
    // Kept for reading attachments created before the GridFS migration.
    data: { type: Buffer, default: null, select: false },
  },
  { timestamps: true, collection: "chat_attachments" },
);
chatAttachmentSchema.pre("validate", function () {
  if (!!this.receiver === !!this.groupId)
    this.invalidate(
      "receiver",
      "chat attachment requires exactly one receiver or group",
    );
  if (!this.gridFsFileId && !this.data)
    this.invalidate("gridFsFileId", "chat attachment content is required");
});
chatAttachmentSchema.index({ sender: 1, receiver: 1, createdAt: -1 });
chatAttachmentSchema.index({ receiver: 1, sender: 1, createdAt: -1 });
chatAttachmentSchema.index({ groupId: 1, createdAt: -1 });
function hasChannelCallDetails(this: { kind?: string }) {
  return this.kind !== "direct";
}
const chatCallInfoSchema = new Schema({
  kind: { type: String, enum: ["group", "direct"] },
  projectId: { type: String, required: hasChannelCallDetails },
  projectName: { type: String, required: hasChannelCallDetails },
  channelName: { type: String, required: hasChannelCallDetails },
  isDefaultChannel: { type: Boolean, required: hasChannelCallDetails },
  callerName: { type: String, required: true },
  answeredAt: Number,
  endedAt: Number,
}, { _id: false });

const chatMessageSchema = new Schema(
  {
    messageId: { type: String, required: true },
    sessionId: { type: String, required: true },
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiver: { type: Schema.Types.ObjectId, ref: "User", required: true },
    groupId: { type: String, default: null },
    project: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    type: {
      type: String,
      enum: ["text", "attachment", "call"],
      required: true,
    },
    body: { type: String, default: "", maxlength: 4000 },
    attachments: [{ type: Schema.Types.ObjectId, ref: "ChatAttachment" }],
    call: chatCallInfoSchema,
    timestamp: { type: Number, required: true },
    sequence: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["queued", "delivered", "read", "failed"],
      default: "queued",
    },
    deliveredAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
    hiddenFor: [{ type: Schema.Types.ObjectId, ref: "User" }],
    recalledAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "chat_messages" },
);
chatMessageSchema.index({ messageId: 1, receiver: 1 }, { unique: true });
chatMessageSchema.index({ sender: 1, updatedAt: 1, _id: 1 });
chatMessageSchema.index({ receiver: 1, updatedAt: 1, _id: 1 });
chatMessageSchema.index({ receiver: 1, status: 1 });
chatMessageSchema.index({ groupId: 1, updatedAt: 1, _id: 1 });
chatMessageSchema.index({ attachments: 1, recalledAt: 1 });

const chatPinSchema = new Schema(
  {
    groupId: { type: String, required: true },
    messageId: { type: String, required: true },
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    record: { type: Schema.Types.ObjectId, ref: "ChatMessageRecord", required: true },
    pinnedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "chat_channel_pins" },
);
chatPinSchema.index({ groupId: 1, messageId: 1, sender: 1 }, { unique: true });
chatPinSchema.index({ groupId: 1, createdAt: -1 });
export const User = mongoose.model("User", userSchema);
export const Project = mongoose.model("Project", projectSchema);
export const ProjectMember = mongoose.model(
  "ProjectMember",
  projectMemberSchema,
);
export const ChatGroupRecord = mongoose.model("ChatGroup", chatGroupSchema);
export const Task = mongoose.model("Task", taskSchema);
const crossProjectLinkSchema = new Schema({
  sourceProject: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  sourceTask: { type: Schema.Types.ObjectId, ref: "Task", required: true },
  targetProject: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  targetTask: { type: Schema.Types.ObjectId, ref: "Task", required: true },
}, { timestamps: true, collection: "cross_project_task_links" });
crossProjectLinkSchema.index({ targetTask: 1, sourceTask: 1 }, { unique: true });
crossProjectLinkSchema.index({ sourceTask: 1 });
export const CrossProjectLink = mongoose.model("CrossProjectLink", crossProjectLinkSchema);
export const ScheduleRevision = mongoose.model("ScheduleRevision", scheduleRevisionSchema);
export const ScheduleBaseline = mongoose.model("ScheduleBaseline", scheduleBaselineSchema);
export const Event = mongoose.model("Event", eventSchema);
export const ProjectInvitation = mongoose.model("ProjectInvitation", projectInvitationSchema);
const chatThreadReplySchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
  groupId: { type: String, required: true },
  messageId: { type: String, required: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, maxlength: 3000 },
  clientId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
}, { collection: "chat_thread_replies" });
chatThreadReplySchema.index({ project: 1, groupId: 1, messageId: 1, sender: 1, author: 1, clientId: 1 }, { unique: true });
export const ChatThreadReply = mongoose.model("ChatThreadReply", chatThreadReplySchema);
export const ChatChannelPin = mongoose.model("ChatChannelPin", chatPinSchema);
export const Discussion = mongoose.model("Discussion", discussionSchema);
export const Document = mongoose.model("Document", documentSchema);
export const Comment = mongoose.model("Comment", commentSchema);
export const Notification = mongoose.model("Notification", notificationSchema);
export const UserBlock = mongoose.model("UserBlock", userBlockSchema);
export const ChatAttachment = mongoose.model(
  "ChatAttachment",
  chatAttachmentSchema,
);
export const ChatMessageRecord = mongoose.model(
  "ChatMessageRecord",
  chatMessageSchema,
);
