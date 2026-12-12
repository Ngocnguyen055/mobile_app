import { Pressable, Text, View } from "react-native";
import { idOf, memberDisplayRole, roleLabels } from "../../domain/projectPolicy.ts";
import type { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import { removeProjectMember } from "../../services/api/projects.ts";
import { useLanguage, useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import type { Project, User } from "../../types/api.ts";
import ChildMemberPicker from "./ChildMemberPicker.tsx";
import InviteProjectMembers from "./InviteProjectMembers.tsx";
import MemberManagementModals from "./MemberManagementModals.tsx";
import ProjectAccessMatrix from "./ProjectAccessMatrix.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

type Props = {
  project: Project;
  currentUserId: string;
  controller: ReturnType<typeof useProjectManagement>;
  onChanged: () => Promise<unknown>;
  onLeft?: () => void;
};

export default function ProjectMembersPanel({ project, currentUserId, controller, onChanged, onLeft }: Props) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { t } = useLanguage();
  const { members, writable, busy, setAppoint, setRemove, setReplacements, setReassign, children } = controller;
  const owner = project.myRole === "DIRECTOR" || project.myRole === "OWNER";
  const canLeave = !owner && writable && Boolean(project.permissions.leaveProject) && !!onLeft;
  const invite = project.permissions.inviteMembers ?? project.permissions.manageMembers;

  const memberActions = (member: User) => {
    const role = memberDisplayRole(project, member);
    const removable = writable && project.permissions.manageMembers && member._id !== idOf(project.owner) &&
      role !== "DIRECTOR" && (role !== "MANAGER" || owner);
    const appointable = writable && !project.parentProject && project.permissions.createChildren &&
      member._id !== idOf(project.owner) && children.length > 0;
    if (!removable && !appointable) return null;
    return <View style={s.memberActions}>
      {appointable && <Pressable accessibilityRole="button" style={s.appointButton} disabled={busy} onPress={() => setAppoint(member)}>
        <Text style={s.appointText}>{t("Phân vào dự án con", "Assign to subproject")}</Text>
      </Pressable>}
      {removable && <Pressable accessibilityRole="button" style={s.removeMemberButton} disabled={busy} onPress={() => {
        setRemove(member);
        setReplacements({});
        setReassign("");
      }}>
        <Text style={s.removeMemberText}>{t("Xóa", "Remove")}</Text>
      </Pressable>}
    </View>;
  };

  return <>
    <View style={s.membersHeadingRow}>
      <Text style={s.heading}>{t("Thành viên", "People")}</Text>
      <View style={s.memberCountBadge}><Text style={s.memberCountText}>{members.length}</Text></View>
    </View>
    {writable && project.parentProject && project.permissions.manageMembers &&
      <ChildMemberPicker key={`child-members-${project._id}`} projectId={project._id} members={members}
        rootMembers={controller.rootMembers} loaded={controller.root?._id === project.rootProject}
        busy={busy} run={controller.run} />}
    {writable && !project.parentProject && invite && <InviteProjectMembers key={`invite-members-${project._id}`} project={project} />}
    {owner && writable
      ? <ProjectAccessMatrix key={`access-matrix-${project._id}`} project={project} members={members} onChanged={onChanged} memberActions={memberActions} />
      : <View style={s.memberList}>
        {members.map((member) => (
          <View key={member._id} style={s.memberCard}>
            <View style={s.memberAvatar}><Text style={s.memberAvatarText}>{member.name.trim().charAt(0).toUpperCase()}</Text></View>
            <View style={s.memberInfo}>
              <Text style={s.memberName} numberOfLines={1}>{member.name}{member._id === currentUserId ? t(" · Bạn", " · You") : ""}</Text>
              <Text style={s.memberEmail} numberOfLines={1}>{uiCopy(roleLabels[memberDisplayRole(project, member)])} · {member.email}</Text>
            </View>
            {memberActions(member)}
          </View>
        ))}
      </View>}
    {canLeave && <Pressable accessibilityRole="button" disabled={busy} style={s.removeMemberButton}
      onPress={() => showDialog(t("Rời nhóm dự án?", "Leave this project?"),
        t("Bạn sẽ mất quyền truy cập dự án và các nhánh thuộc nhóm này. Các việc đang giao cho bạn sẽ trở về chưa phân công.",
          "You will lose access to this project and its subprojects. Your assigned tasks will become unassigned."), [
          { text: t("Ở lại", "Stay"), style: "cancel" },
          { text: t("Rời nhóm", "Leave project"), style: "destructive", onPress: () => void controller.run(async () => {
            await removeProjectMember(project._id, currentUserId, { version: project.version, reassignTo: null, replacementManagers: [] });
            onLeft?.();
          }, undefined, false) },
        ])}>
      <Text style={s.removeMemberText}>{t("Rời nhóm", "Leave project")}</Text>
    </Pressable>}
    <MemberManagementModals controller={controller} />
  </>;
}
