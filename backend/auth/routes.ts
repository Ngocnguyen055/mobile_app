import bcrypt from "bcryptjs";
import { z } from "zod";
import { listContactsForUser } from "../contactService.ts";
import { User } from "../models.ts";

import type { Express } from "express";
import { claimDeviceSession, newDeviceSession, revokeSession, signSessionToken } from "./session.ts";
import { fitsNewPassword } from "../../shared/accountValidation.ts";
import { check } from "../http/validation.ts";

const deviceId = z.string().uuid().transform((id) => id.toLowerCase()).optional();

export function installAuthRoutes(app: Express) {
  app.post("/auth/register", async (req, res) => {
    const data = check(
      z.object({
        name: z.string().trim().min(1).max(80),
        email: z.string().trim().email().max(120),
        password: z.string().min(8).max(100).refine(fitsNewPassword, "Password exceeds 72 UTF-8 bytes"),
        deviceId,
      }),
      req.body,
    );
    const email = data.email.toLowerCase();
    if (await User.exists({ email }))
      return res.status(409).json({ error: "email already used" });
    const session = newDeviceSession(data.deviceId);
    const user = await User.create({
      name: data.name,
      email,
      passwordHash: await bcrypt.hash(data.password, 10),
      activeSession: session,
    });
    return res.status(201).set("Cache-Control", "no-store").json({
      token: signSessionToken(user.id, session),
      user: { id: user.id, name: user.name, email: user.email },
    });
  });
  app.post("/auth/login", async (req, res) => {
    const data = check(
      z.object({ email: z.string().trim().email().max(120), password: z.string().min(1).max(100), deviceId }),
      req.body,
    );
    const user = await User.findOne({ email: data.email.toLowerCase() });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash)))
      return res.status(401).json({ error: "invalid credentials" });
    const session = await claimDeviceSession(user.id, data.deviceId);
    if (!session) return res.status(409).json({
      error: "Tài khoản đang đăng nhập trên thiết bị khác. Hãy đăng xuất ở thiết bị đó rồi thử lại.",
      code: "ACCOUNT_SESSION_ACTIVE",
    });
    return res.set("Cache-Control", "no-store").json({
      token: signSessionToken(user.id, session),
      user: { id: user.id, name: user.name, email: user.email },
    });
  });

}

export function installAccountRoutes(app: Express) {
  app.post("/auth/logout", async (req, res) => {
    await revokeSession(req.userId!, req.sessionId!);
    res.status(204).end();
  });
  app.get("/me", async (req, res) => {
    const user = await User.findById(req.userId).select("name email");
    res.json(user);
  });
  app.get("/contacts", async (req, res) => {
    return res.json(await listContactsForUser(req.userId!));
  });

}
