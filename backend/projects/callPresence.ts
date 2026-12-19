import { randomUUID } from "node:crypto";
import mongoose, { Schema, type ClientSession } from "mongoose";
import { channelCallHeartbeatMs, type ChannelCallInfo } from "../../shared/channelCall.ts";
import { ChatMessageRecord, User } from "../models.ts";
import { HttpError } from "../projectAccess.ts";
import { transaction } from "./mutations.ts";

const seatSchema = new Schema({
  id: { type: String, required: true },
  userId: { type: String, required: true },
  expiresAt: { type: Date, required: true },
}, { _id: false });
const channelCallSchema = new Schema({
  _id: { type: String, required: true },
  messageId: { type: String, required: true },
  seats: { type: [seatSchema], required: true },
  leaseUntil: Date,
});
channelCallSchema.index({ leaseUntil: 1 });
export const ChannelCall = mongoose.model("ChannelCall", channelCallSchema);

const leaseMs = 10 * channelCallHeartbeatMs;
type CallPresence = { participantId: string; callId?: string };
type CallScope = {
  key: string;
  members: string[];
  channel?: Omit<ChannelCallInfo, "callerName" | "endedAt"> & { groupId: string };
};
type ActiveCall = InstanceType<typeof ChannelCall>;

export async function requireActiveCall(key: string, callId: string) {
  if (!await ChannelCall.exists({ _id: key, messageId: callId, leaseUntil: { $gt: new Date() } }))
    throw new HttpError(409, "Cuộc gọi đã kết thúc.", "CALL_ENDED");
}

async function recordEnd(call: ActiveCall, endedAt: Date, session: ClientSession) {
  await ChatMessageRecord.updateMany(
    { messageId: call.messageId, type: "call", "call.endedAt": { $exists: false } },
    { $set: { "call.endedAt": +endedAt } }, { session },
  );
}

async function finishCall(call: ActiveCall, session: ClientSession) {
  const now = new Date();
  await recordEnd(call, call.leaseUntil && call.leaseUntil < now ? call.leaseUntil : now, session);
  await ChannelCall.updateOne({ _id: call._id }, { $set: { seats: [] }, $unset: { leaseUntil: 1 } }, { session });
}

export async function keepChatCall(scope: CallScope, userId: string, input: CallPresence) {
  const keep = () => transaction(async (session) => {
    const now = new Date();
    const current = await ChannelCall.findById(scope.key).session(session);
    const members = new Set(scope.members);
    const seats = current?.seats.filter((seat) => seat.expiresAt > now && members.has(seat.userId)) ?? [];
    if (input.callId && (input.callId !== current?.messageId || !seats.length))
      throw new HttpError(409, "Cuộc gọi đã kết thúc.", "CALL_ENDED");
    const seat = { id: input.participantId, userId, expiresAt: new Date(+now + leaseMs) };
    const activeSeats = [...seats.filter((other) => other.userId !== userId), seat];

    if (current && seats.length) {
      const leaseUntil = new Date(Math.max(...activeSeats.map((active) => +active.expiresAt)));
      await ChannelCall.updateOne({ _id: scope.key }, { $set: { seats: activeSeats, leaseUntil } }, { session });
      if (!scope.channel && activeSeats.length === 2 && seats.length === 1) {
        await ChatMessageRecord.updateOne(
          { messageId: current.messageId, type: "call", "call.answeredAt": { $exists: false } },
          { $set: { "call.answeredAt": +now } }, { session },
        );
      }
      return current.messageId;
    }

    if (current?.leaseUntil) await recordEnd(current, current.leaseUntil < now ? current.leaseUntil : now, session);
    const caller = await User.findById(userId).select("name").session(session).lean();
    if (!caller) throw new HttpError(401, "Tài khoản không còn khả dụng.");
    const messageId = randomUUID();
    await ChannelCall.updateOne({ _id: scope.key }, {
      $set: { messageId, seats: [seat], leaseUntil: seat.expiresAt },
    }, { session, upsert: true });
    const { channel } = scope;
    // Both users can sync the single direct record. Group chat retains its per-recipient rows.
    const recipients = [...members].filter((receiver) => channel || receiver !== userId);
    await ChatMessageRecord.insertMany(recipients.map((receiver) => ({
      messageId, sessionId: messageId, sender: new mongoose.Types.ObjectId(userId), receiver: new mongoose.Types.ObjectId(receiver),
      groupId: channel?.groupId ?? null, project: channel?.projectId ?? null, type: "call", timestamp: +now,
      sequence: 0, status: "delivered", body: channel ? "Cuộc gọi nhóm" : "Cuộc gọi",
      call: channel ? {
        projectId: channel.projectId, projectName: channel.projectName, channelName: channel.channelName,
        isDefaultChannel: channel.isDefaultChannel, callerName: caller.name,
      } : { kind: "direct", callerName: caller.name },
    })), { session });
    return messageId;
  });
  try {
    return await keep();
  } catch (error) {
    // The first two joins can race to create the conversation's presence row.
    if ((error as { code?: number })?.code !== 11000) throw error;
    return keep();
  }
}

export async function leaveChatCall(key: string, userId: string, input: CallPresence) {
  await transaction(async (session) => {
    const call = await ChannelCall.findById(key).session(session);
    if (!call || (input.callId && input.callId !== call.messageId)) return;
    if (!call.seats.some((seat) => seat.id === input.participantId && seat.userId === userId)) return;
    const now = new Date();
    const seats = call.seats.filter((seat) => seat.expiresAt > now && (seat.id !== input.participantId || seat.userId !== userId));
    if (!seats.length) return finishCall(call, session);
    const leaseUntil = new Date(Math.max(...seats.map((seat) => +seat.expiresAt)));
    await ChannelCall.updateOne({ _id: key }, { $set: { seats, leaseUntil } }, { session });
  });
}

export function startChatCallCleanup() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const expiredAt = new Date();
      const expired = await ChannelCall.find({ leaseUntil: { $lte: expiredAt } }).limit(50).select("_id").lean();
      for (const { _id } of expired) {
        await transaction(async (session) => {
          const call = await ChannelCall.findOne({ _id, leaseUntil: { $lte: expiredAt } }).session(session);
          if (call) await finishCall(call, session);
        });
      }
    } catch {
      // Retry on the next pass after a database interruption.
    } finally {
      running = false;
    }
  }, channelCallHeartbeatMs);
  timer.unref();
  return () => clearInterval(timer);
}
