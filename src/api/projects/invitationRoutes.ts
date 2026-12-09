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

export function installProjectInvitationLink(app: Express) {
  app.get("/join/project/:invitationId", (req, res) => {
    const { invitationId } = req.params;
    if (!objectId.safeParse(invitationId).success) return res.sendStatus(404);
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    }).type("html").send(`<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lời mời dự án DayMate</title><main><h1>Lời mời dự án</h1>
<p>Đăng nhập vào DayMate bằng tài khoản đã được mời để đọc và trả lời trong Thông báo.</p>
<a href="studentplanner://project-invitations/${invitationId}">Mở trong DayMate</a></main></html>`);
  });
}

export function installProjectInvitationRoutes(app: Express) {
  app.get("/projects/:projectId/member-candidates", async (req, res) => {
    const access = await projectAccess(projectId(req), req.userId!);
    requireWritable(access);
    const child = Boolean(access.project.parentProject);
    requirePermission(access, child ? "manageMembers" : "inviteMembers");
    const query = z.string().trim().min(child ? 0 : 2).max(120).parse(req.query.q ?? "");
    const pending = child ? [] : await ProjectInvitation.distinct("recipient", { project: access.project._id, ...valid() });
    const pattern = new RegExp(quoteRegex(query), "i");
    const users = await User.find({
      _id: {
        $nin: [...projectMemberIds(access.project), ...pending],
        ...(access.project.parentProject && { $in: projectMemberIds(access.root) }),
      },
      ...(query && { $or: [{ email: pattern }, { name: pattern }] }),
    }).select("name email").sort({ name: 1, _id: 1 }).limit(child ? 200 : 12).lean();
    res.json(users);
  });

  app.get(path, async (req, res) => {
    const access = await projectAccess(projectId(req), req.userId!);
    requirePermission(access, access.project.parentProject ? "manageMembers" : "inviteMembers");
    const rows = await ProjectInvitation.find({
      project: access.project._id, ...valid(), ...(!access.permissions.manageMembers && { invitedBy: req.userId }),
    })
      .select("recipient expiresAt role").populate("recipient", "name email").sort({ createdAt: -1 }).lean();
    res.json(rows.filter((row) => row.recipient));
  });

  app.post(path, async (req, res) => {
    const { userId } = z.object({ userId: objectId }).strict().parse(req.body);
    const inviter = req.userId!;
    const invite = await transaction(async (session) => {
      const access = await projectAccess(projectId(req), inviter, session);
      requireWritable(access);
      requirePermission(access, access.project.parentProject ? "manageMembers" : "inviteMembers");
      if (access.project.parentProject)
        throw new HttpError(409, "Hãy thêm thành viên từ danh sách của dự án tổng.");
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

  app.post("/projects/:projectId/members", async (req, res) => {
    const { userIds } = z.object({ userIds: z.array(objectId.transform((id) => id.toLowerCase())).min(1).max(200) }).strict().parse(req.body);
    const actorId = req.userId!;
    const added = await transaction(async (session) => {
      const access = await projectAccess(projectId(req), actorId, session);
      requireWritable(access);
      requirePermission(access, "manageMembers");
      if (!access.project.parentProject)
        throw new HttpError(409, "Hãy gửi lời mời để thêm thành viên vào dự án này.");
      const eligible = new Set(projectMemberIds(access.root));
      if (userIds.some((id) => !eligible.has(id)))
        throw new HttpError(400, "Chỉ có thể thêm thành viên thuộc dự án tổng.");
      const current = new Set(projectMemberIds(access.project));
      const recipients = [...new Set(userIds)].filter((id) => !current.has(id));
      if (!recipients.length) return 0;
      await touchScope(access, session, true);
      for (const recipient of recipients) {
        await setMember(access.project, recipient, recipient === String(access.root.owner) ? "DIRECTOR" : "EMPLOYEE", session);
        await ProjectInvitation.deleteOne({ project: access.project._id, recipient }, { session });
      }
      await emitNotification({
        actorId,
        recipientIds: recipients,
        projectId: access.project.id,
        type: "project_member_added",
        title: `Bạn đã được thêm vào ${access.project.name}`,
        session,
      });
      return recipients.length;
    });
    res.json({ added });
  });

  app.delete(`${path}/:invitationId`, async (req, res) => {
    const id = objectId.parse(req.params.invitationId);
    await transaction(async (session) => {
      const access = await projectAccess(projectId(req), req.userId!, session);
      requirePermission(access, access.project.parentProject ? "manageMembers" : "inviteMembers");
      await ProjectInvitation.deleteOne({
        _id: id, project: access.project._id, ...(!access.permissions.manageMembers && { invitedBy: req.userId }),
      }, { session });
    });
    res.json({ ok: true });
  });

  app.get("/project-invitations", async (req, res) => {
    res.json(await readProjectInvitations(req.userId!));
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
      requirePermission(access, access.project.parentProject ? "manageMembers" : "inviteMembers");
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

export async function readProjectInvitations(userId: string) {
  const rows = await ProjectInvitation.find({ recipient: userId, ...valid() })
    .select("project invitedBy expiresAt role")
    .populate<{ project: { _id: string; name: string; kind: string; parentProject: string | null; archived: boolean } | null }>({
      path: "project", select: "name kind parentProject archived", match: { deletedAt: null },
    })
    .populate("invitedBy", "name").sort({ createdAt: -1 }).lean();
  const parentIds = rows.flatMap(({ project }) => project?.parentProject ? [project.parentProject] : []);
  const hiddenParents = new Set((await Project.find({ _id: { $in: parentIds }, deletedAt: { $ne: null } }).distinct("_id")).map(String));
  return rows.filter((row) => row.project && !row.project.archived && !hiddenParents.has(String(row.project.parentProject)));
}
