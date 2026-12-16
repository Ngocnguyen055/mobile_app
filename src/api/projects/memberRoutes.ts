import type { Express } from "express";
import { z } from "zod";
import {
  Project,
  ProjectInvitation,
  ProjectMember,
  Task
} from "../models.ts";
import { emitNotification } from "../notifications.ts";
import {
  HttpError,
  adjustableMemberPermissions,
  idOf,
  permissionsForProject,
  projectAccess,
  projectDto,
  projectMemberIds,
  requirePermission,
  requireWritable,
} from "../projectAccess.ts";

import {
  appoint,
  checkVersion,
  projectId,
  touch,
  touchScope,
  transaction,
} from "./mutations.ts";
import { objectId, version } from "./schemas.ts";
import { inheritedMemberPermissions } from "../../shared/memberPermissions.ts";
import { recordActivity } from "./trackingModels.ts";
const permissionFields = Object.fromEntries(adjustableMemberPermissions.map((key) => [key, z.boolean().optional()])) as
  Record<(typeof adjustableMemberPermissions)[number], z.ZodOptional<z.ZodBoolean>>;

export function installProjectMemberRoutes(app: Express) {
  app.patch("/projects/:projectId/access", async (req, res) => {
    const input = z.object({
      version: z.number().int().positive(),
      leadId: objectId.transform((id) => id.toLowerCase()).nullable().optional(),
      members: z.array(z.object({
        userId: objectId.transform((id) => id.toLowerCase()),
        ...permissionFields,
      }).strict()).max(200).default([]),
    }).strict().refine((value) => new Set(value.members.map((member) => member.userId)).size === value.members.length)
      .parse(req.body);
    await transaction(async (session) => {
      const actorId = req.userId!;
      const access = await projectAccess(projectId(req), actorId, session);
      requireWritable(access);
      if (access.role !== "DIRECTOR" && access.role !== "OWNER")
        throw new HttpError(403, "Chỉ chủ dự án được chỉnh vai trò và quyền.");
      checkVersion(access, input.version);
      const { project, root } = access;
      const ownerId = idOf(root.owner);
      const eligible = new Set(projectMemberIds(project));
      if (input.members.some((member) => member.userId === ownerId || !eligible.has(member.userId)))
        throw new HttpError(400, "Chọn thành viên hiện có trong dự án để chỉnh quyền.");
      const formerLead = idOf(project.manager);
      const changeLead = input.leadId !== undefined && (input.leadId ?? "") !== formerLead;
      if (changeLead) {
        requirePermission(access, "appointManager");
        if (input.leadId) {
          if (!eligible.has(input.leadId)) throw new HttpError(400, "Người phụ trách cần là thành viên của dự án con.");
          await appoint(access, input.leadId, session);
        } else {
          if (formerLead && formerLead !== ownerId)
            await ProjectMember.updateOne({ project: project._id, user: formerLead }, { $set: { role: "EMPLOYEE" } }, { session });
          await Project.updateOne({ _id: project._id }, { $set: { manager: null } }, { session });
          project.manager = null;
        }
      }
      const previous = input.members.length ? await ProjectMember.find({
        project: project._id, user: { $in: input.members.map(({ userId }) => userId) },
      }).select("user permissionOverrides").session(session).lean() : [];
      const overridesByUser = new Map(previous.map((entry) => [idOf(entry.user), entry.permissionOverrides]));
      for (const member of input.members) {
        const changes = { ...member };
        const overrides = overridesByUser.get(member.userId);
        const role = project.kind !== "hierarchical" ? "MEMBER" : idOf(project.manager) === member.userId ? "MANAGER" : "EMPLOYEE";
        const defaults = permissionsForProject(project.kind, Boolean(project.parentProject), role);
        for (const key of Object.keys(inheritedMemberPermissions) as Array<keyof typeof inheritedMemberPermissions>) {
          const combined = inheritedMemberPermissions[key];
          if (changes[combined] !== undefined && changes[key] === undefined && overrides?.[key] == null)
            changes[key] = overrides?.[combined] ?? defaults[key];
        }
        const values = Object.fromEntries(adjustableMemberPermissions.flatMap((key) =>
          typeof changes[key] === "boolean" ? [[`permissionOverrides.${key}`, changes[key]]] : [],
        ));
        if (!Object.keys(values).length) continue;
        await ProjectMember.updateOne({ project: project._id, user: member.userId },
          { $set: values, $setOnInsert: { role } }, { session, upsert: true });
      }
      if (changeLead || input.members.length) {
        await touchScope(access, session, changeLead);
        if (changeLead) await recordActivity(project.id, actorId, "lead_changed", session, { assignee: input.leadId ?? null });
        if (input.members.length) await recordActivity(project.id, actorId, "permissions_changed", session,
          { assignee: input.members.length === 1 ? input.members[0].userId : null });
        await emitNotification({
          actorId,
          recipientIds: [...input.members.map((member) => member.userId), ...(changeLead ? [formerLead, input.leadId ?? ""].filter(Boolean) : [])],
          projectId: project.id, type: "project_permissions_changed",
          title: `Vai trò hoặc quyền của bạn trong ${project.name} đã thay đổi`, session,
        });
      }
    });
    res.json({ ok: true });
  });

  app.patch("/projects/:projectId/members/:userId/permissions", async (req, res) => {
    const userId = objectId.parse(req.params.userId).toLowerCase();
    const input = z.object({
      version,
      ...permissionFields,
    }).strict().parse(req.body);
    await transaction(async (session) => {
      const access = await projectAccess(projectId(req), req.userId!, session);
      requireWritable(access);
      if (access.role !== "OWNER" && access.role !== "DIRECTOR")
        throw new HttpError(403, "Chỉ chủ dự án được chỉnh quyền thành viên.");
      if (userId === idOf(access.root.owner))
        throw new HttpError(400, "Quyền của chủ dự án được xác định theo vai trò.");
      if (!projectMemberIds(access.project).includes(userId))
        throw new HttpError(404, "Không tìm thấy thành viên trong dự án.");
      checkVersion(access, input.version);
      const updates = Object.fromEntries(adjustableMemberPermissions.flatMap((key) =>
        typeof input[key] === "boolean" ? [[`permissionOverrides.${key}`, input[key]]] : [],
      ));
      if (!Object.keys(updates).length) return;
      const role = access.project.kind !== "hierarchical" ? "MEMBER" :
        idOf(access.project.manager) === userId ? "MANAGER" : "EMPLOYEE";
      await ProjectMember.updateOne({ project: access.project._id, user: userId },
        { $set: updates, $setOnInsert: { role } }, { session, upsert: true });
      await touchScope(access, session);
      await recordActivity(access.project.id, req.userId!, "permissions_changed", session, { assignee: userId });
      await emitNotification({
        actorId: req.userId!,
        recipientIds: [userId],
        projectId: access.project.id,
        type: "project_permissions_changed",
        title: `Quyền của bạn trong ${access.project.name} đã được cập nhật`,
        session,
      });
    });
    res.json({ ok: true });
  });

  app.put("/projects/:projectId/manager", async (req, res) => {
    const input = z
      .object({ userId: objectId, version })
      .strict()
      .parse(req.body);
    await transaction(async (session) => {
      const access = await projectAccess(projectId(req), req.userId!, session);
      requireWritable(access);
      checkVersion(access, input.version);
      await appoint(access, input.userId, session);
      await touchScope(access, session, true);
      await recordActivity(access.project.id, req.userId!, "lead_changed", session, { assignee: input.userId });
      await emitNotification({
        actorId: req.userId!,
        recipientIds: [input.userId],
        projectId: access.project.id,
        type: "manager_appointed",
        title: `Bạn được giao phụ trách ${access.project.name}`,
        session,
      });
    });
    return res.json(
      await projectDto(await projectAccess(projectId(req), req.userId!)),
    );
  });
  app.delete("/projects/:projectId/members/:userId", async (req, res) => {
    const input = z
      .object({
        version,
        reassignTo: objectId.nullable().optional(),
        replacementManagers: z
          .array(z.object({ projectId: objectId, userId: objectId }).strict())
          .max(200)
          .default([]),
      })
      .strict()
      .parse(req.body ?? {});
    const removedId = objectId.parse(req.params.userId).toLowerCase();
    await transaction(async (session) => {
      const access = await projectAccess(projectId(req), req.userId!, session);
      const leaving = removedId === req.userId;
      requirePermission(access, leaving ? "leaveProject" : "manageMembers");
      requireWritable(access);
      checkVersion(access, input.version);
      if (leaving && (input.reassignTo || input.replacementManagers.length))
        throw new HttpError(400, "Chỉ chủ dự án được chuyển phân công khi thành viên rời nhóm.");
      if (removedId === idOf(access.root.owner))
        throw new HttpError(403, "cannot remove project owner/director");
      if (!projectMemberIds(access.project).includes(removedId)) return;
      const children =
        access.project.kind === "hierarchical" && !access.project.parentProject
          ? await Project.find({
            parentProject: access.project._id,
            members: removedId,
          }).session(session)
          : [];
      const scopes = [access.project, ...children];
      for (const scope of scopes) {
        if (!leaving && !scope.deletedAt && idOf(scope.manager) === removedId) {
          if (access.role !== "DIRECTOR")
            throw new HttpError(403, "only director can replace manager");
          const replacement = input.replacementManagers.find(
            (item) => item.projectId === scope.id,
          );
          if (!replacement || replacement.userId === removedId)
            throw new HttpError(
              409,
              `manager replacement required: ${scope.id}`,
            );
          await appoint(
            await projectAccess(scope.id, req.userId!, session),
            replacement.userId,
            session,
          );
          await emitNotification({
            actorId: req.userId!,
            recipientIds: [replacement.userId],
            projectId: scope.id,
            type: "manager_appointed",
            title: `Bạn được giao phụ trách ${scope.name}`,
            session,
          });
        }
        if (
          !scope.deletedAt && input.reassignTo &&
          (input.reassignTo === removedId ||
            !projectMemberIds(scope).includes(input.reassignTo))
        )
          throw new HttpError(
            400,
            `replacement assignee must belong to affected project: ${scope.id}`,
          );
      }
      for (const scope of scopes) {
        await ProjectMember.deleteOne(
          { project: scope._id, user: removedId },
          { session },
        );
        await Project.updateOne(
          { _id: scope._id },
          {
            $pull: { members: removedId },
            $unset: { [`workloadCapacity.${removedId}`]: 1 },
            ...((leaving || scope.deletedAt) && idOf(scope.manager) === removedId && { $set: { manager: null } }),
          },
          { session },
        );
        await Task.updateMany(
          { project: scope._id, assignee: removedId },
          {
            ...(input.reassignTo && !scope.deletedAt
              ? { $set: { assignee: input.reassignTo } }
              : { $unset: { assignee: 1 } }),
            $inc: { version: 1 },
          },
          { session },
        );
        await touch(scope, session, true);
        if (input.reassignTo && !scope.deletedAt)
          await emitNotification({
            actorId: req.userId!,
            recipientIds: [input.reassignTo],
            projectId: scope.id,
            type: "task_assigned",
            title: "Công việc đã được chuyển giao cho bạn",
            session,
          });
      }
      if (leaving) {
        await ProjectInvitation.deleteMany({
          project: { $in: scopes.map((scope) => scope._id) }, invitedBy: removedId,
        }, { session });
        await emitNotification({
          actorId: removedId, recipientIds: [idOf(access.root.owner)], projectId: access.project.id,
          includeOwner: true, type: "project_member_left",
          title: `Một thành viên đã rời ${access.project.name}`, session,
        });
      }
      if (access.project.parentProject) await touch(access.root, session);
    });
    return res.json({ ok: true });
  });

}
