export const adjustableMemberPermissions = [
  "inviteMembers", "leaveProject", "manageTasks", "deleteEvents", "moderate",
  "manageChannels", "pinMessages", "manageResources", "manageWorkload",
] as const;

export type MemberPermission = (typeof adjustableMemberPermissions)[number];
export type MemberPermissions = Record<MemberPermission, boolean>;

export const inheritedMemberPermissions = { deleteEvents: "manageTasks", pinMessages: "moderate", manageWorkload: "manageResources" } as const;
export const projectRoleLabels = {
  OWNER: { vi: "Chủ dự án", en: "Project owner" },
  DIRECTOR: { vi: "Chủ dự án tổng", en: "Program owner" },
  MANAGER: { vi: "Người phụ trách", en: "Project lead" },
  MEMBER: { vi: "Thành viên", en: "Member" },
  EMPLOYEE: { vi: "Thành viên", en: "Member" },
} as const;

export type ProjectRole = keyof typeof projectRoleLabels;

