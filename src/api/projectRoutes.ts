import type { Express } from "express";
import { installProjectChatGroupRoutes } from "./projects/chatGroupRoutes.ts";
import { installChatCallRoutes } from "./projects/chatCallRoutes.ts";
import { installProjectMemberRoutes } from "./projects/memberRoutes.ts";
import { installProjectInvitationRoutes } from "./projects/invitationRoutes.ts";
import { installProjectProgressRoutes } from "./projects/progressRoutes.ts";
import { installProjectPlanningRoutes } from "./projects/planningRoutes.ts";
import { installProjectCrudRoutes } from "./projects/routes.ts";
export { withWritableProject } from "./projectAccess.ts";

export function installProjectRoutes(app: Express) {
  installProjectCrudRoutes(app);
  installProjectMemberRoutes(app);
  installProjectInvitationRoutes(app);
  installChatCallRoutes(app);
  installProjectChatGroupRoutes(app);
  installProjectProgressRoutes(app);
  installProjectPlanningRoutes(app);
}
