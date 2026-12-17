import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { projectRoleLabels } from "../../../shared/memberPermissions.ts";
import { idOf } from "../../domain/projectPolicy.ts";
import { updateProjectAccess } from "../../services/api/projects.ts";
import { useLanguage } from "../../services/language.ts";
import { colors, radius, spacing } from "../../styles/theme.ts";
import type { MemberPermissions, Project, ProjectRole, User } from "../../types/api.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import { errorMessage } from "../../utils/errors.ts";

const permissions = [
  ["inviteMembers", "Mời thành viên", "Invite members"],
  ["leaveProject", "Tự rời nhóm", "Leave project"],
  ["manageTasks", "Thêm / sửa sự kiện", "Add / edit events"],
  ["deleteEvents", "Xóa sự kiện", "Delete events"],
  ["moderate", "Ẩn bài / xóa bình luận", "Hide posts / remove comments"],
  ["manageChannels", "Tạo / xóa kênh", "Create / delete channels"],
  ["pinMessages", "Ghim / bỏ ghim tin", "Pin / unpin messages"],
  ["manageResources", "Sửa ngân sách / giờ", "Edit budget / hours"],
  ["manageWorkload", "Sửa tải việc", "Edit workload capacity"],
] as const satisfies ReadonlyArray<readonly [keyof MemberPermissions, string, string]>;

export default function ProjectAccessMatrix({ project, members, onChanged, memberActions }: {
  project: Project;
  members: User[];
  onChanged: () => Promise<unknown>;
  memberActions: (member: User) => ReactNode;
}) {
  const { t, language } = useLanguage();
  const permissionColumns = permissions.filter(([key]) => key !== "inviteMembers" || !project.parentProject);
  const [changes, setChanges] = useState<Record<string, Partial<MemberPermissions>>>({});
  const [newLead, setNewLead] = useState<string | null | undefined>();
  const [expandedMember, setExpandedMember] = useState<string>();
  const [editingRole, setEditingRole] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const baseVersion = useRef<number | null>(null);
  const owner = idOf(project.owner);
  const currentLead = idOf(project.manager);
  const lead = newLead === undefined ? currentLead : newLead ?? "";
  const leadChanged = lead !== currentLead;
  const changed = Object.keys(changes).length > 0 || leadChanged;
  const canAssignLead = !!project.parentProject && project.permissions.appointManager;
  const roleLabel = (role: ProjectRole) => projectRoleLabels[role][language];
  const draftRole = (member: User): ProjectRole => member._id === owner
    ? project.kind === "hierarchical" ? "DIRECTOR" : "OWNER"
    : project.kind === "independent" ? "MEMBER" : canAssignLead && lead === member._id ? "MANAGER" : "EMPLOYEE";
  const permitted = (member: User, key: keyof MemberPermissions) => {
    const editing = changes[member._id]?.[key];
    if (editing !== undefined) return editing;
    const fixed = member.permissionOverrides?.[key];
    if (fixed !== undefined) return fixed;
    if (key === "leaveProject") return member._id !== owner;
    if (key !== "inviteMembers" && canAssignLead && leadChanged && (member._id === lead || member._id === currentLead) && member._id !== owner)
      return member._id === lead;
    return member.adjustablePermissions?.[key] ?? false;
  };
  const rememberVersion = () => { baseVersion.current ??= project.version; };
  const togglePermission = (person: User, key: keyof MemberPermissions) => {
    rememberVersion();
    setChanges((state) => ({ ...state, [person._id]: { ...state[person._id], [key]: !permitted(person, key) } }));
  };
  const reset = () => {
    setChanges({}); setNewLead(undefined); setEditingRole(false); setError("");
    baseVersion.current = null;
  };
  const save = async () => {
    if (busy || !changed) return;
    setBusy(true);
    setError("");
    try {
      await updateProjectAccess(project._id, {
        version: baseVersion.current ?? project.version,
        ...(leadChanged && { leadId: lead || null }),
        members: Object.entries(changes).map(([userId, values]) => ({ userId, ...values })),
      });
      reset();
      await onChanged();
    } catch (cause) {
      setError(errorMessage(cause, t("Chưa lưu được quyền.", "Access changes could not be saved.")));
    } finally {
      setBusy(false);
    }
  };

  return <View style={s.matrix}>
    <Text accessibilityRole="header" style={s.title}>{t("Vai trò và quyền", "Roles and permissions")}</Text>
    {members.map((person) => {
      const personRole = draftRole(person);
      const roleName = roleLabel(personRole);
      const expanded = expandedMember === person._id;
      const ownerRow = person._id === owner;
      const canChangeRole = canAssignLead && !ownerRow;
      const actions = expanded ? memberActions(person) : null;

      return <View key={person._id} style={s.memberRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${person.name}, ${person.email}, ${roleName}`}
          accessibilityHint={t("Mở hoặc thu gọn phần quyền", "Expand or collapse permissions")}
          accessibilityState={{ expanded }}
          onPress={() => {
            setExpandedMember((current) => current === person._id ? undefined : person._id);
            setEditingRole(false);
          }}
          style={({ pressed }) => [s.memberHeader, expanded && s.expandedHeader, pressed && s.pressed]}
        >
          <View style={s.fill}>
            <Text style={s.name} numberOfLines={2}>{person.name}</Text>
            <Text style={s.muted} numberOfLines={1}>{person.email}</Text>
          </View>
          <Text style={s.roleLabel}>{roleName}</Text>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.primaryDark} />
        </Pressable>
        {expanded && <View style={s.memberDetails}>
          {(canChangeRole || actions) && <View style={s.memberControls}>
            {canChangeRole && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: editingRole, disabled: busy }}
                disabled={busy}
                onPress={() => setEditingRole((current) => !current)}
                style={({ pressed }) => [s.roleButton, pressed && s.pressed]}
              >
                <Text style={s.roleButtonText}>{t("Đổi vai trò", "Change role")}</Text>
                <Icon name={editingRole ? "chevron-up" : "chevron-down"} size={16} color={colors.primaryDark} />
              </Pressable>
            )}
            {actions}
          </View>}
          {editingRole && canChangeRole && (
            <View accessibilityRole="radiogroup" style={s.dropdown}>
              <Text style={s.muted}>{t("Mỗi dự án con có một người phụ trách. Chọn người khác sẽ chuyển vai trò hiện tại.", "Each subproject has one lead. Selecting a new lead transfers that role.")}</Text>
              {(["EMPLOYEE", "MANAGER"] as const).map((role) => (
                <Pressable
                  key={role}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: personRole === role, disabled: busy }}
                  disabled={busy}
                  style={s.option}
                  onPress={() => {
                    rememberVersion();
                    setNewLead(role === "MANAGER" ? person._id : personRole === "MANAGER" ? null : newLead);
                    setEditingRole(false);
                  }}
                >
                  <Icon name={personRole === role ? "check-circle" : "circle"} size={17} color={colors.primaryDark} />
                  <Text style={s.name}>{roleLabel(role)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={s.permissionChecks}>
            {permissionColumns.map(([key, vi, en]) => (
              <PermissionCheck key={key} label={t(vi, en)} person={person.name}
                checked={permitted(person, key)} disabled={ownerRow || busy} onPress={() => togglePermission(person, key)} />
            ))}
          </View>
        </View>}
      </View>;
    })}
    {!!error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
    {changed && <View style={s.actions}>
      <Button label={t("Bỏ thay đổi", "Discard changes")} secondary disabled={busy} onPress={reset} />
      <Button label={busy ? t("Đang lưu…", "Saving…") : t("Lưu thay đổi", "Save changes")} disabled={busy} onPress={() => void save()} />
    </View>}
  </View>;
}

function PermissionCheck({ label, person, checked, disabled, onPress }: {
  label: string; person: string; checked: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={`${label} · ${person}`}
    accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress}
    style={[s.checkCell, disabled && s.locked]}>
    <Icon name={checked ? "check-square" : "square"} size={21} color={checked ? colors.primaryDark : colors.textSoft} />
    <Text style={[s.muted, s.fill]}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  matrix: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 },
  title: { color: colors.text, fontWeight: "800", fontSize: 16, marginBottom: 4 },
  memberRow: { borderBottomWidth: 1, borderColor: colors.border },
  memberHeader: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 8, paddingHorizontal: 8, paddingVertical: 9, borderRadius: radius.small },
  expandedHeader: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  fill: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontWeight: "700", fontSize: 13 },
  muted: { color: colors.textSoft, fontSize: 12, lineHeight: 17 },
  roleLabel: { color: colors.primaryDark, fontWeight: "700", fontSize: 12, maxWidth: "40%", flexShrink: 1, textAlign: "right" },
  memberDetails: { paddingHorizontal: 8, paddingVertical: 6, gap: 4 },
  memberControls: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  roleButton: { minHeight: spacing.control, flexDirection: "row", alignItems: "center", gap: 6, marginRight: "auto", paddingHorizontal: 4 },
  roleButtonText: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  permissionChecks: { flexDirection: "row", flexWrap: "wrap" },
  checkCell: { width: "50%", minHeight: spacing.control, flexDirection: "row", gap: 6, alignItems: "center", paddingRight: 8 },
  locked: { opacity: 0.55 },
  dropdown: { padding: 8, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  option: { minHeight: 43, paddingHorizontal: 8, flexDirection: "row", gap: 8, alignItems: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 6, paddingTop: 7 },
  error: { color: colors.dangerDark, fontSize: 13 },
});
