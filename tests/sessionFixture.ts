import { vi } from "vitest";
import * as sessions from "../backend/auth/session.ts";

export function signTestSession(userId: string) {
  return sessions.signSessionToken(userId, sessions.newDeviceSession());
}

export function mockActiveSession() {
  return vi.spyOn(sessions, "isActiveSession").mockResolvedValue(true);
}
