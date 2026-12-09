import mongoose, { type ClientSession } from "mongoose";
import { adjustableMemberPermissions, type MemberPermissions, type ProjectRole } from "../shared/memberPermissions.ts";
export { adjustableMemberPermissions, type ProjectRole } from "../shared/memberPermissions.ts";
import {
  ChatGroupRecord,
  Project,
  ProjectMember,
  User,
} from "./models.ts";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
export type ProjectDocument = mongoose.HydratedDocument<
  mongoose.InferSchemaType<typeof Project.schema>
>;
export type ProjectPermissions = MemberPermissions & {
  manageMembers: boolean;
  manageProject: boolean;
  createChildren: boolean;
  appointManager: boolean;
};
type MemberPermissionOverrides = Partial<Record<typeof adjustableMemberPermissions[number], boolean | null>>;
export type ProjectAccess = {
  project: ProjectDocument;
  root: ProjectDocument;
  role: ProjectRole;
  permissions: ProjectPermissions;
  archived: boolean;
};
export const idOf = (value: unknown): string => {
  if (value && typeof value === "object" && "_id" in value)
    return String(value._id);
  return String(value ?? "");
};
export const projectMemberIds = (project: {
  members?: unknown[];
}): string[] => [...new Set((project.members ?? []).map(idOf))];

/** Independent project members share event permissions; hierarchy scopes those permissions. */
export function permissionsForProject(
  kind: string,
  isChild: boolean,
  role: ProjectRole,
): ProjectPermissions {
  const independent = kind !== "hierarchical";
  const owner = role === "OWNER";
  const director = role === "DIRECTOR";
  const manager = role === "MANAGER";
  const childManager = isChild && manager;
  return {
    manageMembers: independent ? owner : director || (!isChild && manager),
    inviteMembers: !isChild && (independent ? owner : director || manager),
    leaveProject: !owner && !director,
    manageTasks: independent ? true : director || childManager,
    deleteEvents: independent ? true : director || childManager,
    manageProject: independent ? owner : director || childManager,
    manageChannels: independent ? owner : director || childManager,
    moderate: independent ? owner : director || childManager,
    pinMessages: independent ? owner : director || childManager,
    manageResources: independent ? owner : director || childManager,
    manageWorkload: independent ? owner : director || childManager,
    createChildren: !independent && !isChild && director,
    appointManager: !independent && isChild && director,
  };
}

function withMemberOverrides(permissions: ProjectPermissions, overrides?: MemberPermissionOverrides | null, isChild = false) {
  // Preserve the combined permission for existing rows until a specific override is saved.
  permissions.deleteEvents = overrides?.manageTasks ?? permissions.deleteEvents;
  permissions.pinMessages = overrides?.moderate ?? permissions.pinMessages;
  permissions.manageWorkload = overrides?.manageResources ?? permissions.manageWorkload;
  for (const key of adjustableMemberPermissions) {
    if (typeof overrides?.[key] === "boolean") permissions[key] = overrides[key];
  }
  if (isChild) permissions.inviteMembers = false;
  return permissions;
}

export async function projectAccess(
  projectId: string,
  userId: string,
  session?: ClientSession,
): Promise<ProjectAccess> {
  if (!mongoose.isValidObjectId(projectId) || !mongoose.isValidObjectId(userId))
    throw new HttpError(400, "invalid ID");
  const project = await Project.findById(projectId).session(session ?? null);
  if (!project || project.deletedAt) throw new HttpError(404, "project not found");
  const root = project.parentProject
    ? await Project.findById(project.parentProject).session(session ?? null)
    : project;
  if (!root || root.deletedAt) throw new HttpError(404, "project not found");
  const independent = project.kind !== "hierarchical";
  const director = !independent && idOf(root.owner) === userId;
  if (!projectMemberIds(root).includes(userId) && !director)
    throw new HttpError(403, "project access denied");
  if (!projectMemberIds(project).includes(userId) && !director)
    throw new HttpError(403, "project access denied");
  let role: ProjectRole;
  let overrides: MemberPermissionOverrides | null | undefined;
  if (director) role = "DIRECTOR";
  else if (independent && idOf(project.owner) === userId) role = "OWNER";
  else {
    const [membership, managesChild] = await Promise.all([
      ProjectMember.findOne({
        project: project._id,
        user: userId,
      }).session(session ?? null),
      independent || project.parentProject
        ? Promise.resolve(null)
        : Project.exists({
            parentProject: project._id,
            manager: userId,
            deletedAt: null,
          }).session(session ?? null),
    ]);
    // Manager mirror allows old schema hydration during the explicit migration only.
    overrides = membership?.permissionOverrides;
    role = independent ? "MEMBER" :
      managesChild ||
      (project.parentProject &&
        membership?.role === "MANAGER" &&
        idOf(project.manager) === userId)
        ? "MANAGER"
        : "EMPLOYEE";
  }
  return {
    project,
    root,
    role,
    permissions: withMemberOverrides(permissionsForProject(project.kind, !!project.parentProject, role), overrides, Boolean(project.parentProject)),
    archived: !!project.archived || !!root.archived,
  };
}
export function requireWritable(access: ProjectAccess): void {
  if (access.archived) throw new HttpError(423, "project archived; read only");
}
export const assertWritable = requireWritable;
export function requirePermission(
  access: ProjectAccess,
  permission: keyof ProjectPermissions,
): void {
  if (!access.permissions[permission])
    throw new HttpError(403, `permission denied: ${permission}`);
}

/** Retry the complete authorization + mutation when archive/member changes conflict. */
export async function withWritableProject<T>(
  projectId: string,
  userId: string,
  action: (access: ProjectAccess, session: ClientSession) => Promise<T>,
  permission?: keyof ProjectPermissions,
): Promise<T> {
  return mongoose.connection.transaction(async (session) => {
    const access = await lockWritableProject(
      projectId,
      userId,
      session,
      permission,
    );
    return action(access, session);
  });
}

/** Also used when moving an event between project scopes in one transaction. */
export async function lockWritableProject(
  projectId: string,
  userId: string,
  session: ClientSession,
  permission?: keyof ProjectPermissions,
): Promise<ProjectAccess> {
  const access = await projectAccess(projectId, userId, session);
  requireWritable(access);
  if (permission) requirePermission(access, permission);
  const scopes =
    idOf(access.root._id) === idOf(access.project._id)
      ? [access.project]
      : [access.root, access.project];
  for (const scope of scopes) {
    scope.version = (scope.version || 1) + 1;
    await Project.updateOne(
      { _id: scope._id },
      { $set: { version: scope.version } },
      { session },
    );
  }
  return access;
}

export async function accessibleProjectIds(
  userId: string,
  session?: ClientSession,
): Promise<string[]> {
  if (!mongoose.isValidObjectId(userId)) return [];
  const projects = await Project.find({
    deletedAt: null,
    $or: [{ members: userId }, { owner: userId }],
  }).session(session ?? null);
  const directorRoots = projects.filter(
    (p) =>
      p.kind === "hierarchical" && !p.parentProject && idOf(p.owner) === userId,
  );
  const children = directorRoots.length
    ? await Project.find({
        parentProject: { $in: directorRoots.map((p) => p._id) },
        deletedAt: null,
      }).session(session ?? null)
    : [];
  // A removed root member never retains child access, even if stale mirror data exists.
  const rootIds = [
    ...new Set(
      projects.filter((p) => p.parentProject).map((p) => idOf(p.parentProject)),
    ),
  ];
  const roots = rootIds.length
    ? await Project.find({ _id: { $in: rootIds }, deletedAt: null }).session(session ?? null)
    : [];
  const visible = projects.filter(
    (p) =>
      !p.parentProject ||
      roots.some(
        (r) =>
          idOf(r._id) === idOf(p.parentProject) &&
          (projectMemberIds(r).includes(userId) || idOf(r.owner) === userId),
      ),
  );
  return [...new Set([...visible, ...children].map((p) => idOf(p._id)))];
}

export async function projectDto(access: ProjectAccess) {
  const { project, root, role, permissions, archived } = access;
  const ids = projectMemberIds(project);
  const [users, memberships, childManagers] = await Promise.all([
    User.find({ _id: { $in: ids } })
      .select("name email")
      .lean(),
    ProjectMember.find({ project: project._id }).lean(),
    project.kind === "hierarchical" && !project.parentProject
      ? Project.distinct("manager", {
          parentProject: project._id,
          manager: { $in: ids },
          deletedAt: null,
        })
      : Promise.resolve([]),
  ]);
  return {
    ...project.toObject(),
    workloadCapacity: Object.fromEntries(ids.flatMap((id) => {
      const minutes = project.workloadCapacity?.get(id);
      return minutes === undefined ? [] : [[id, minutes]];
    })),
    rootProject: idOf(root._id),
    allowCrossProjectLinks: !!root.allowCrossProjectLinks,
    parentProject: project.parentProject ? idOf(project.parentProject) : null,
    kind: project.kind || "independent",
    archived,
    myRole: role,
    permissions,
    // Directory display only; never grants management rights on the root project.
    childManagerIds: childManagers.map(idOf),
    members: users.map((user) => {
      const membership = memberships.find((m) => idOf(m.user) === idOf(user._id));
      const memberRole = membership?.role ??
        (project.kind === "hierarchical"
          ? idOf(user._id) === idOf(root.owner) ? "DIRECTOR" : "EMPLOYEE"
          : idOf(user._id) === idOf(project.owner) ? "OWNER" : "MEMBER");
      const memberPermissions = withMemberOverrides(
        permissionsForProject(project.kind, !!project.parentProject, memberRole),
        membership?.permissionOverrides,
        Boolean(project.parentProject),
      );
      return {
        _id: idOf(user._id),
        name: user.name,
        email: user.email,
        role: memberRole,
        ...((role === "OWNER" || role === "DIRECTOR") && {
          permissionOverrides: Object.fromEntries(adjustableMemberPermissions.flatMap((key) =>
            typeof membership?.permissionOverrides?.[key] === "boolean" ? [[key, membership.permissionOverrides[key]]] : [],
          )),
          adjustablePermissions: Object.fromEntries(adjustableMemberPermissions.map((key) => [key, memberPermissions[key]])),
        }),
      };
    }),
  };
}

function projectChatGroupDto(
  project: ProjectDocument,
  root: ProjectDocument,
  group: {
    id: string;
    name: string;
    isDefault: boolean;
    deleted?: boolean;
  },
) {
  const rootMembers = new Set(projectMemberIds(root));
  return {
    ...group,
    deleted: !!group.deleted,
    ownerId: idOf(project.manager || root.owner),
    members: projectMemberIds(project).filter(
      (id) => rootMembers.has(id) || id === idOf(root.owner),
    ),
    version: project.chatRevision || 1,
    projectId: idOf(project._id),
    archived: !!project.archived || !!root.archived,
  };
}

export async function listProjectChatGroups(access: ProjectAccess) {
  const rows = await ChatGroupRecord.find({
    project: access.project._id,
    deletedAt: null,
  }).sort({ createdAt: 1, _id: 1 });
  return [
    projectChatGroupDto(access.project, access.root, {
      id: access.project.chatGroupId!,
      name: "Chung",
      isDefault: true,
    }),
    ...rows.map((row) =>
      projectChatGroupDto(access.project, access.root, {
        id: row.groupId,
        name: row.name,
        isDefault: false,
      }),
    ),
  ];
}

export async function getProjectChatGroup(groupId: string) {
  let project = await Project.findOne({ chatGroupId: groupId });
  let group = {
    id: groupId,
    name: "Chung",
    isDefault: true,
    deleted: false,
  };
  if (!project) {
    const stored = await ChatGroupRecord.findOne({ groupId });
    if (!stored) return null;
    project = await Project.findById(stored.project);
    if (!project) return null;
    group = {
      id: stored.groupId,
      name: stored.name,
      isDefault: false,
      deleted: !!stored.deletedAt,
    };
  }
  const root = project.parentProject
    ? await Project.findById(project.parentProject)
    : project;
  if (!root || root.deletedAt || project.deletedAt) return null;
  return projectChatGroupDto(project, root, group);
}

export function effectiveTaskStatus(
  task: { status: string; dueAt?: Date | string | null },
  now = Date.now(),
) {
  return task.status !== "done" && task.dueAt && +new Date(task.dueAt) < now
    ? "overdue"
    : task.status;
}
