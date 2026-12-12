import { projectRoleLabels } from "../../shared/memberPermissions.ts";
import { projectMemberIds, type ProjectAccess } from "../projectAccess.ts";

export function projectViewerContext(access: ProjectAccess, userId: string) {
  const { project, role, archived } = access;
  return {
    role,
    scope: project.parentProject ? "subproject" : project.kind === "hierarchical" ? "program" : "project",
    archived,
    enrolled: projectMemberIds(project).includes(userId),
  } as const;
}

export function describeProjectViewerAccess(access: ProjectAccess, userId: string, language: "vi" | "en") {
  const { project, permissions } = access;
  const { role, scope, archived, enrolled } = projectViewerContext(access, userId);
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const scopeLabel = {
    program: t("dự án tổng", "program"), subproject: t("dự án con", "subproject"), project: t("dự án", "project"),
  }[scope];
  const roleLabel = projectRoleLabels[role][language];
  const roleLine = t(`Vai trò của bạn trong ${scopeLabel} “${project.name}” là ${roleLabel}.`,
    `Your role in the ${scopeLabel} “${project.name}” is ${roleLabel}.`);
  if (archived) return `${roleLine}\n\n${t("Dự án đang được lưu trữ và chỉ có thể xem.", "This project is archived and read-only.")}`;

  const labels = [
    [permissions.manageProject && scope === "program", t("Quản lý cài đặt dự án tổng và công việc trong các dự án con", "Manage program settings and tasks in subprojects")],
    [permissions.manageProject && scope !== "program", role === "MANAGER"
      ? t("Quản lý cài đặt, tạo công việc và phân công trong nhóm, trừ chủ dự án tổng", "Manage settings, create tasks, and assign them to team members other than the program owner")
      : t("Quản lý cài đặt, tạo và phân công công việc", "Manage project settings, create and assign tasks")],
    [permissions.inviteMembers && scope !== "subproject", t("Gửi lời mời vào dự án", "Send project invitations")],
    [permissions.manageMembers && scope === "subproject", t("Thêm người từ danh sách thành viên dự án tổng", "Add members from the parent program")],
    [permissions.manageMembers, t("Gỡ thành viên phù hợp khỏi dự án", "Remove eligible project members")],
    [role === "OWNER" || role === "DIRECTOR", t("Chỉnh quyền của thành viên", "Edit member permissions")],
    [permissions.createChildren, t("Tạo dự án con", "Create subprojects")],
    [permissions.appointManager, t("Chỉ định người phụ trách dự án con này", "Appoint a lead for this subproject")],
    [permissions.manageTasks, t("Thêm hoặc sửa sự kiện dự án", "Add or edit project events")],
    [permissions.deleteEvents, t("Xóa sự kiện dự án", "Delete project events")],
    [permissions.manageChannels, t("Tạo kênh và xóa kênh tùy chỉnh", "Create channels and remove custom channels")],
    [enrolled && permissions.pinMessages, t("Ghim hoặc bỏ ghim tin nhắn", "Pin or unpin messages")],
    [permissions.moderate, t("Ẩn bài viết hoặc xóa bình luận", "Hide posts or remove comments")],
    [permissions.manageResources, t("Sửa ngân sách và giờ dự án", "Edit the project budget and hours")],
    [permissions.manageWorkload, t("Sửa năng lực làm việc của thành viên", "Edit member workload capacity")],
    [enrolled && permissions.leaveProject, t("Tự rời dự án", "Leave this project")],
  ] as const;
  const entries = labels.filter(([allowed]) => allowed).map(([, label]) => `• ${label}`);
  const notes = [
    scope === "program" && role === "DIRECTOR"
      ? t("Bạn có quyền mở các dự án con. Quyền tham gia chat được xét riêng theo danh sách thành viên của từng dự án con.",
        "You can access subprojects. Chat participation is determined separately by membership in each subproject.")
      : null,
    scope === "subproject" && !enrolled
      ? t("Bạn có quyền truy cập dự án con này. Để tham gia chat, tài khoản cần có tên trong danh sách thành viên dự án con.",
        "You can access this subproject. To participate in chat, your account must be in its roster.")
      : null,
    !permissions.manageProject
      ? t("Bạn có thể cập nhật trạng thái công việc mình được giao theo quy trình của dự án.",
        "You can update tasks assigned to you according to the project workflow.")
      : null,
  ].filter(Boolean);
  return [
    roleLine,
    entries.length ? [t("Các quyền đang bật trong dự án này", "Your current project permissions"), ...entries].join("\n") : null,
    ...notes,
  ].filter(Boolean).join("\n\n");
}
