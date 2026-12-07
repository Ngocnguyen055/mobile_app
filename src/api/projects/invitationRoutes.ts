import type { Express } from "express";
import { z } from "zod";
import { Project, ProjectInvitation, User } from "../models.ts";
import { emitNotification } from "../notifications.ts";
import { HttpError, projectAccess, projectMemberIds, requirePermission, requireWritable, type ProjectAccess } from "../projectAccess.ts";
import { appoint, memberUser, projectId, setMember, touchScope, transaction } from "./mutations.ts";
import { objectId } from "./schemas.ts";

const path = "/projects/:projectId/invitations";
const valid = () => ({ expiresAt: { $gt: new Date() } });
export const invitationExpiration = () => new Date(Date.now() + 7 * 24 * 60 * 60_000);
const quoteRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function checkRecipient(access: ProjectAccess, recipient: string) {
  if (projectMemberIds(access.project).includes(recipient))
    throw new HttpError(409, "Người này đã là thành viên dự án.");
  if (access.project.parentProject && !projectMemberIds(access.root).includes(recipient))
    throw new HttpError(400, "Người được mời cần tham gia dự án cha trước.");
}

export function installProjectInvitationRoutes(app: Express) {
  app.get("/projects/:projectId/member-candidates", async (req, res) => {
    const access = await projectAccess(projectId(req), req.userId!);
    requireWritable(access);
    requirePermission(access, "manageMembers");
    const query = z.string().trim().min(2).max(120).parse(req.query.q);
    const pending = await ProjectInvitation.distinct("recipient", { project: access.project._id, ...valid() });
    const pattern = new RegExp(quoteRegex(query), "i");
    const users = await User.find({
      _id: {
        $nin: [...projectMemberIds(access.project), ...pending],
        ...(access.project.parentProject && { $in: projectMemberIds(access.root) }),
      },
      $or: [{ email: pattern }, { name: pattern }],
    }).select("name email").sort({ name: 1, _id: 1 }).limit(12).lean();
    res.json(users);
  });

  app.get(path, async (req, res) => {
    const access = await projectAccess(projectId(req), req.userId!);
    requirePermission(access, "manageMembers");
    const rows = await ProjectInvitation.find({ project: access.project._id, ...valid() })
      .select("recipient expiresAt role").populate("recipient", "name email").sort({ createdAt: -1 }).lean();
    res.json(rows.filter((row) => row.recipient));
  });

  app.post(path, async (req, res) => {
    const { userId } = z.object({ userId: objectId }).strict().parse(req.body);
    const inviter = req.userId!;
    const invite = await transaction(async (session) => {
      const access = await projectAccess(projectId(req), inviter, session);
      requireWritable(access);
      requirePermission(access, "manageMembers");
      checkRecipient(access, userId);
      await memberUser({ userId }, session);
      await touchScope(access, session);
      const key = { project: access.project._id, recipient: userId };
      const pending = await ProjectInvitation.findOne({ ...key, ...valid() }).session(session);
      if (pending) return pending;
      await ProjectInvitation.deleteOne(key, { session });
      const [created] = await ProjectInvitation.create([{
        ...key, invitedBy: inviter, expiresAt: invitationExpiration(),
      }], { session });
      return created;
    });
    return res.status(201).json({ _id: invite.id, expiresAt: invite.expiresAt });
  });

  // Older releases display the server's upgrade message instead of adding a member directly.
  app.post("/projects/:projectId/members", async (req) => {
    const access = await projectAccess(projectId(req), req.userId!);
    requireWritable(access);
    requirePermission(access, "manageMembers");
    throw new HttpError(409, "Hãy cập nhật DayMate để gửi lời mời tham gia dự án.");
  });

  app.delete(`${path}/:invitationId`, async (req, res) => {
    const id = objectId.parse(req.params.invitationId);
    await transaction(async (session) => {
      const access = await projectAccess(projectId(req), req.userId!, session);
      requirePermission(access, "manageMembers");
      await ProjectInvitation.deleteOne({ _id: id, project: access.project._id }, { session });
    });
    res.json({ ok: true });
  });

  app.get("/project-invitations", async (req, res) => {
    const rows = await ProjectInvitation.find({ recipient: req.userId, ...valid() })
      .select("project invitedBy expiresAt role")
      .populate<{ project: { _id: string; name: string; kind: string; parentProject: string | null; archived: boolean } | null }>({
        path: "project", select: "name kind parentProject archived", match: { deletedAt: null },
      })
      .populate("invitedBy", "name").sort({ createdAt: -1 }).lean();
    const parentIds = rows.flatMap(({ project }) => project?.parentProject ? [project.parentProject] : []);
    const hiddenParents = new Set((await Project.find({ _id: { $in: parentIds }, deletedAt: { $ne: null } }).distinct("_id")).map(String));
    res.json(rows.filter((row) => row.project && !row.project.archived && !hiddenParents.has(String(row.project.parentProject))));
  });

  app.post("/project-invitations/:invitationId/respond", async (req, res) => {
    const id = objectId.parse(req.params.invitationId);
    const { accept } = z.object({ accept: z.boolean() }).strict().parse(req.body);
    const recipient = req.userId!;
    const selector = { _id: id, recipient, ...valid() };
    if (!accept) {
      await ProjectInvitation.deleteOne(selector);
      return res.json({ ok: true });
    }
    const joined = await transaction(async (session) => {
      const invite = await ProjectInvitation.findOne(selector).session(session);
      if (!invite) throw new HttpError(404, "Lời mời đã hết hạn hoặc đã được xử lý.");
      const access = await projectAccess(String(invite.project), String(invite.invitedBy), session);
      requirePermission(access, "manageMembers");
      requireWritable(access);
      await touchScope(access, session, true);
      checkRecipient(access, recipient);
      await setMember(access.project, recipient, access.project.kind === "hierarchical" ? "EMPLOYEE" : "MEMBER", session);
      if (invite.role === "manager" && !access.project.manager) await appoint(access, recipient, session);
      await ProjectInvitation.deleteOne(selector, { session });
      await emitNotification({
        actorId: recipient,
        recipientIds: [String(invite.invitedBy)],
        projectId: access.project.id,
        type: "project_invitation_accepted",
        title: `Lời mời vào ${access.project.name} đã được chấp nhận`,
        session,
      });
      return access.project.id;
    });
    res.json({ ok: true, projectId: joined });
  });
}
