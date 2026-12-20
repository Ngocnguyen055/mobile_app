import mongoose, { Schema } from "mongoose";

const authorization = new Schema({
  stateHash: String,
  verifier: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  ticketHash: String,
  code: String,
}, { _id: false });

const connection = new Schema({
  user: { type: Schema.Types.ObjectId, required: true, unique: true },
  authorization,
  subject: String,
  accountEmail: String,
  calendarId: String,
  creatingCalendar: Boolean,
  refreshToken: String,
  primaryGranted: { type: Boolean, default: false },
  primaryWritable: { type: Boolean, default: false },
  tasksGranted: { type: Boolean, default: false },
  tasksIssue: String,
  tasksRetryAt: Date,
  requiresReconnect: { type: Boolean, default: false },
  lastSyncedAt: Date,
  lastSyncIssue: String,
  nextSyncAt: Date,
  leaseId: String,
  leaseUntil: Date,
});
connection.index({ "authorization.stateHash": 1 }, { unique: true, sparse: true });
connection.index({ nextSyncAt: 1 });

const eventLink = new Schema({
  connection: { type: Schema.Types.ObjectId, required: true },
  calendarId: { type: String, required: true },
  source: { type: String, required: true },
  googleId: { type: String, required: true },
  signature: String,
});
eventLink.index({ connection: 1, calendarId: 1, source: 1 }, { unique: true });

const importedEvent = new Schema({
  _id: { type: String, required: true },
  title: { type: String, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  allDay: { type: Boolean, required: true },
  location: String,
  googleUrl: String,
  googleRevision: String,
  googleTaskStatus: { type: String, enum: ["completed", "needsAction"] },
}, { _id: false });

const calendarPreview = new Schema({
  connection: { type: Schema.Types.ObjectId, required: true, unique: true },
  subject: { type: String, required: true },
  events: [importedEvent],
  tasks: [importedEvent],
});

export const GoogleCalendarConnection = mongoose.model("GoogleCalendarConnection", connection);
export const GoogleCalendarEventLink = mongoose.model("GoogleCalendarEventLink", eventLink);
export const GoogleCalendarPreview = mongoose.model("GoogleCalendarPreview", calendarPreview);
export type CalendarConnection = mongoose.HydratedDocument<mongoose.InferSchemaType<typeof connection>>;

export const googleLeaseDuration = 90_000;
export const availableGoogleLease = (now: Date) => ({
  $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
});

export function queueGoogleCalendarSync(user: string, now = new Date(), foreground = false) {
  return GoogleCalendarConnection.findOneAndUpdate(
    {
      user, refreshToken: { $exists: true }, requiresReconnect: false,
      ...(foreground && { lastSyncIssue: { $exists: false } }),
    },
    { $min: { nextSyncAt: now } },
    { new: true },
  );
}
