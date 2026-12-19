import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { installAccountRoutes, installAuthRoutes } from "./auth/routes.ts";
import type { GoogleCalendarConfig } from "./calendar/googleClient.ts";
import { installGoogleEventRoutes } from "./calendar/googleEventRoutes.ts";
import { installGoogleCalendarCallback, installGoogleCalendarRoutes } from "./calendar/googleRoutes.ts";
import { installCalendarRoutes } from "./calendar/routes.ts";
import { installChatPersistenceRoutes } from "./chatPersistenceRoutes.ts";
import { installDirectChatRoutes } from "./directChatRoutes.ts";
import { installDiscussionRoutes } from "./discussionRoutes.ts";
import { auth } from "./http/auth.ts";
import { errorHandler } from "./http/errorHandler.ts";
import { installNotificationRoutes } from "./notifications.ts";
import { installProjectRoutes } from "./projectRoutes.ts";
import { installProjectAnswerRoutes } from "./projects/answerRoutes.ts";
import { assistantBudget } from "./projects/assistantProvider.ts";
import { installAssistantSettings } from "./projects/assistantAccess.ts";
import { installProjectInvitationLink } from "./projects/invitationRoutes.ts";
import { installTaskRoutes } from "./tasks/routes.ts";
import { installSearchRoutes } from "./searchRoutes.ts";
import { installTrackingRoutes } from "./projects/trackingRoutes.ts";

/** Compose HTTP middleware and routes without opening a database or listening port. */
export function createApi(googleCalendar?: GoogleCalendarConfig) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors());
  app.use(express.json({ limit: "100kb" }));
  app.get("/health", (_req, res) => {
    const mongo = mongoose.connection.readyState === 1;
    res.status(mongo ? 200 : 503).set("Cache-Control", "no-store").json({ service: "api", mongo });
  });
  installAuthRoutes(app);
  installGoogleCalendarCallback(app, googleCalendar);
  installProjectInvitationLink(app);
  app.use(auth);
  installAssistantSettings(app);
  installSearchRoutes(app);
  installProjectRoutes(app);
  app.use(["/assistant/answers", "/projects/:projectId/answers"], assistantBudget);
  installProjectAnswerRoutes(app, !!googleCalendar);
  installDiscussionRoutes(app);
  installNotificationRoutes(app);
  installDirectChatRoutes(app);
  installChatPersistenceRoutes(app);
  installAccountRoutes(app);
  installCalendarRoutes(app, !!googleCalendar);
  installGoogleCalendarRoutes(app, googleCalendar);
  installGoogleEventRoutes(app, googleCalendar);
  installTaskRoutes(app);
  installTrackingRoutes(app);
  app.use(errorHandler);
  return app;
}
