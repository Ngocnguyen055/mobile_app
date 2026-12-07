import {
  Pressable,
  Text,
  View,
} from "react-native";
import {
  idOf,
  memberDisplayRole,
  roleLabels
} from "../../domain/projectPolicy.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import type { Project } from "../../types/api.ts";
import InviteProjectMembers from "./InviteProjectMembers.tsx";

import type { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import MemberManagementModals from "./MemberManagementModals.tsx";
type Props = {
  project: Project;
  currentUserId: string;
  controller: ReturnType<typeof useProjectManagement>
};
export default function ProjectMembersPanel({ project, currentUserId, controller }: Props) {
  const {
    setAppoint,
    setRemove,
    setReplacements,
    setReassign,
    busy,
    members,
    children,
    writable,
  } = controller;

  return (
    <>
      <View style={s.membersHeadingRow}>
        <Text style={s.heading}>
          Thành viên ·{" "}
          {project.kind === "hierarchical"
            ? "Dự án phân cấp"
            : "Dự án độc lập"}
        </Text>
        <View style={s.memberCountBadge}>
          <Text style={s.memberCountText}>{members.length}</Text>
        </View>
      </View>
      {project.permissions.manageMembers && writable && <InviteProjectMembers project={project} />}
      <View style={s.memberList}>
        {members.map((member) => {
          const displayRole = memberDisplayRole(project, member);
          const isCurrentUser = member._id === currentUserId;
          const canReplaceManager =
            project.myRole === "DIRECTOR" ||
            project.permissions.appointManager;
          const canRemove =
            writable &&
            project.permissions.manageMembers &&
            member._id !== idOf(project.owner) &&
            displayRole !== "DIRECTOR" &&
            (displayRole !== "MANAGER" || canReplaceManager);
          const canAppoint =
            writable &&
            project.kind === "hierarchical" &&
            !project.parentProject &&
            project.permissions.createChildren &&
            displayRole !== "DIRECTOR" &&
            children.length > 0;
          return (
            <View key={member._id} style={s.memberCard}>
              <View style={s.memberAvatar}>
                <Text style={s.memberAvatarText}>
                  {member.name.trim().charAt(0).toLocaleUpperCase("vi") ||
                    "?"}
                </Text>
              </View>
              <View style={s.memberInfo}>
                <View style={s.memberNameRow}>
                  <Text style={s.memberName} numberOfLines={1}>
                    {member.name}
                  </Text>
                  <View style={s.memberRoleBadge}>
                    <Text style={s.memberRoleText}>
                      {roleLabels[displayRole]}
                    </Text>
                  </View>
                  {isCurrentUser && (
                    <View style={s.memberMeBadge}>
                      <Text style={s.memberMeText}>Bạn</Text>
                    </View>
                  )}
                </View>
                <Text style={s.memberEmail} numberOfLines={1}>
                  {member.email}
                </Text>
              </View>
              {(canAppoint || canRemove) && (
                <View style={s.memberActions}>
                  {canAppoint && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Bổ nhiệm ${member.name} làm Trưởng phòng`}
                      disabled={busy}
                      onPress={() => setAppoint(member)}
                      style={[s.appointButton, busy && s.disabled]}
                    >
                      <Text style={s.appointText}>Bổ nhiệm</Text>
                    </Pressable>
                  )}
                  {canRemove && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Xóa ${member.name} khỏi dự án`}
                      disabled={busy}
                      onPress={() => {
                        setRemove(member);
                        setReplacements({});
                        setReassign("");
                      }}
                      style={[s.removeMemberButton, busy && s.disabled]}
                    >
                      <Text style={s.removeMemberText}>Xóa</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>
      <MemberManagementModals controller={controller} />
    </>
  );
}
