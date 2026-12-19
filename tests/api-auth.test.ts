import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApi } from "../backend/index.ts";
import { User } from "../backend/models.ts";
import { newDeviceSession, signSessionToken } from "../backend/auth/session.ts";
import { fitsNewPassword } from "../shared/accountValidation.ts";
import type { AddressInfo } from "node:net";

afterEach(() => vi.restoreAllMocks());

describe("API guards without a database connection", () => {
  it("counts multibyte characters before hashing a new password", () => {
    for (const char of ["a", "đ", "ệ", "🗓"]) {
      const full = char.repeat(72 / Buffer.byteLength(char));
      expect(fitsNewPassword(full)).toBe(true);
      expect(fitsNewPassword(full + "a")).toBe(false);
    }
  });
  it("rejects unauthenticated project reads and malformed registration before touching MongoDB", async () => {
    const server = createApi().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const unauthenticated = await fetch(`${url}/projects`);
      expect(unauthenticated.status).toBe(401);
      const invalid = await fetch(`${url}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "A",
          email: "invalid",
          password: "short",
        }),
      });
      expect(invalid.status).toBe(400);
      const long = await fetch(`${url}/auth/register`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "QA", email: "qa@example.test", password: "ệ".repeat(25) }),
      });
      expect(long.status).toBe(400);
      const malformed = await fetch(`${url}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "\u0000",
      });
      expect(malformed.status).toBe(400);
      expect(await malformed.json()).toEqual({ error: "Invalid JSON body" });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe("one active device", () => {
  it("returns a conflict when another device already holds the session", async () => {
    const deviceId = randomUUID();
    const user = new User({ name: "QA", email: "qa@example.test", passwordHash: bcrypt.hashSync("ValidPassword", 4) });
    const findUser = vi.spyOn(User, "findOne")
      .mockReturnValueOnce(Promise.resolve(user) as never)
      .mockReturnValueOnce({ select: () => ({ lean: async () => null }) } as never);
    const claim = vi.spyOn(User, "updateOne").mockResolvedValue({ matchedCount: 0 } as never);
    const server = createApi().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const response = await fetch(`${url}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password: "ValidPassword", deviceId }),
      });
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual(expect.objectContaining({ code: "ACCOUNT_SESSION_ACTIVE" }));
      expect(claim.mock.calls[0][0]).toMatchObject({
        _id: user.id,
        $or: [{ "activeSession.expiresAt": { $exists: false } }, {
          "activeSession.expiresAt": { $lte: expect.any(Date) },
        }],
      });
      expect(findUser).toHaveBeenLastCalledWith(expect.objectContaining({ "activeSession.deviceId": deviceId }));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("revokes the authenticated session on logout and rejects its token afterwards", async () => {
    const userId = "000000000000000000000011";
    const session = newDeviceSession();
    const token = signSessionToken(userId, session);
    const active = vi.spyOn(User, "exists").mockResolvedValueOnce({ _id: userId } as never).mockResolvedValue(null);
    const revoke = vi.spyOn(User, "updateOne").mockResolvedValue({ matchedCount: 1 } as never);
    const server = createApi().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const headers = { Authorization: `Bearer ${token}` };
      expect((await fetch(`${url}/auth/logout`, { method: "POST", headers })).status).toBe(204);
      expect(revoke).toHaveBeenCalledWith(
        { _id: userId, "activeSession.id": session.id },
        { $unset: { activeSession: 1 } }, { timestamps: false },
      );
      expect((await fetch(`${url}/contacts`, { headers })).status).toBe(401);
      expect(active).toHaveBeenLastCalledWith(expect.objectContaining({ _id: userId, "activeSession.id": session.id }));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
