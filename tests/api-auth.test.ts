import { describe, expect, it } from "vitest";
import { createApi } from "../src/api/index.ts";
import { fitsNewPassword } from "../src/shared/accountValidation.ts";
import type { AddressInfo } from "node:net";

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
