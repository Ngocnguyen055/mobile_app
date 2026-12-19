import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { secret } from "../config.ts";
import { User } from "../models.ts";

const sevenDays = 7 * 24 * 60 * 60;

export function newDeviceSession(deviceId: string = randomUUID()) {
  const expiresAt = new Date((Math.floor(Date.now() / 1000) + sevenDays) * 1000);
  return { id: randomUUID(), deviceId, expiresAt };
}

export function signSessionToken(userId: string, session: { id: string; expiresAt: Date }) {
  return jwt.sign({ sub: userId, jti: session.id, exp: +session.expiresAt / 1000 }, secret, { noTimestamp: true });
}

export async function claimDeviceSession(userId: string, deviceId?: string) {
  const candidate = newDeviceSession(deviceId);
  const now = new Date();
  const claimed = await User.updateOne({
    _id: userId,
    $or: [
      { "activeSession.expiresAt": { $exists: false } },
      { "activeSession.expiresAt": { $lte: now } },
    ],
  }, { $set: { activeSession: candidate } }, { timestamps: false });
  if (claimed.matchedCount) return candidate;
  if (!deviceId) return null;

  // A retry on the owning installation keeps the same session and expiration.
  const user = await User.findOne({
    _id: userId,
    "activeSession.deviceId": deviceId,
    "activeSession.expiresAt": { $gt: now },
  }).select("+activeSession").lean();
  return user?.activeSession ?? null;
}

export async function isActiveSession(userId: string, sessionId: string) {
  return !!await User.exists({
    _id: userId, "activeSession.id": sessionId, "activeSession.expiresAt": { $gt: new Date() },
  });
}

export async function revokeSession(userId: string, sessionId: string) {
  await User.updateOne({ _id: userId, "activeSession.id": sessionId },
    { $unset: { activeSession: 1 } }, { timestamps: false });
}
