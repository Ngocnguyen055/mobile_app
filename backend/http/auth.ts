import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { isActiveSession } from "../auth/session.ts";
import { secret } from "../config.ts";
import { objectId } from "./validation.ts";

export async function auth(req: Request, res: Response, next: NextFunction) {
  const bearer = req.header("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!bearer) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const expired = () => res.status(401).json({
    error: "Phiên đăng nhập đã hết hiệu lực. Hãy đăng nhập lại.", code: "SESSION_EXPIRED",
  });
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(bearer, secret, { algorithms: ["HS256"] });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) expired();
    else res.status(401).json({ error: "unauthorized" });
    return;
  }
  const userId = objectId.safeParse(typeof payload === "string" ? undefined : payload.sub);
  const sessionId = typeof payload === "string" ? undefined : payload.jti;
  if (!userId.success || !sessionId || !await isActiveSession(userId.data, sessionId)) {
    expired();
    return;
  }
  req.userId = userId.data;
  req.sessionId = sessionId;
  next();
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      sessionId?: string;
    }
  }
}
