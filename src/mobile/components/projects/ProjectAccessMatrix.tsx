import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { projectRoleLabels } from "../../../shared/memberPermissions.ts";
import { idOf } from "../../domain/projectPolicy.ts";
import { updateProjectAccess } from "../../services/api/projects.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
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
  const [matrixWidth, setMatrixWidth] = useState(0);
  const wide = matrixWidth >= 670;
  const permissionColumns = permissions.filter(([key]) => key !== "inviteMembers" || !project.parentProject);
  const [changes, setChanges] = useState<Record<string, Partial<MemberPermissions>>>({});
  const [newLead, setNewLead] = useState<string | null | undefined>();
  const [editingRole, setEditingRole] = useState("");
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
  const toggle = (person: User, key: keyof MemberPermissions) => {
    rememberVersion();
    setChanges((state) => ({ ...state, [person._id]: { ...state[person._id], [key]: !permitted(person, key) } }));
  };
  const reset = () => {
    setChanges({}); setNewLead(undefined); setEditingRole(""); setError("");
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

  const rows = <>
    {wide && <View style={s.headerRow}>
      <Text style={[s.name, s.fill]}>{t("Thành viên", "Member")}</Text>
      <Text style={[s.name, s.role]}>{t("Vai trò", "Role")}</Text>
      {permissionColumns.map(([key, vi, en]) => <Text key={key} style={s.permission}>{t(vi, en)}</Text>)}
    </View>}
    {members.map((person) => {
      const personRole = draftRole(person);
      const locked = person._id === owner || busy;
      const roleOpen = editingRole === person._id;
      const maySelect = canAssignLead && !locked;
      return <View key={person._id} style={s.memberRow}>
        <View style={[s.row, !wide && s.compact]}>
          <View style={s.fill}>
            <Text style={s.name} numberOfLines={1}>{person.name}</Text>
            <Text style={s.muted} numberOfLines={1}>{person.email}</Text>
          </View>
          <Pressable style={s.role} accessibilityRole="button" accessibilityState={{ disabled: !maySelect, expanded: roleOpen }}
            accessibilityLabel={`${t("Vai trò", "Role")} · ${person.name} · ${roleLabel(personRole)}`}
            disabled={!maySelect} onPress={() => setEditingRole(roleOpen ? "" : person._id)}>
            <Text numberOfLines={2} style={s.roleLabel}>{roleLabel(personRole)}</Text>
            {maySelect && <Icon name="chevron-down" size={16} />}
          </Pressable>
          {wide && permissionColumns.map(([key, vi, en]) => <PermissionCheck key={key} label={t(vi, en)}
            person={person.name} checked={permitted(person, key)} disabled={locked} onPress={() => toggle(person, key)} />)}
        </View>
        {roleOpen && maySelect && <View accessibilityRole="radiogroup" style={s.dropdown}>
          {(["EMPLOYEE", "MANAGER"] as const).map((role) => <Pressable key={role} accessibilityRole="radio"
            accessibilityState={{ checked: personRole === role }} style={s.option} onPress={() => {
              rememberVersion();
              setNewLead(role === "MANAGER" ? person._id : personRole === "MANAGER" ? null : newLead);
              setEditingRole("");
            }}>
            <Icon name={personRole === role ? "check-circle" : "circle"} size={17} color={colors.primaryDark} />
            <Text style={s.name}>{roleLabel(role)}</Text>
          </Pressable>)}
        </View>}
        {memberActions(person)}
        {!wide && <View style={s.mobileChecks}>
          {permissionColumns.map(([key, vi, en]) => <PermissionCheck key={key} label={t(vi, en)}
            person={person.name} showLabel checked={permitted(person, key)} disabled={locked} onPress={() => toggle(person, key)} />)}
        </View>}
      </View>;
    })}
  </>;
  return <View style={s.matrix} onLayout={({ nativeEvent }) => setMatrixWidth(nativeEvent.layout.width)}>
    <Text accessibilityRole="header" style={s.title}>{t("Vai trò và quyền", "Roles and permissions")}</Text>
    {canAssignLead && <Text style={s.muted}>{t("Mỗi dự án con có một người phụ trách. Chọn người khác sẽ chuyển vai trò hiện tại.", "Each subproject has one lead. Selecting a new lead transfers that role.")}</Text>}
    {wide ? <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator
      contentContainerStyle={s.wideScroll}><View style={{ minWidth: 265 + permissionColumns.length * 94 }}>{rows}</View></ScrollView> : rows}
    {!!error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
    {changed && <View style={s.actions}>
      <Button label={t("Bỏ thay đổi", "Discard changes")} secondary disabled={busy} onPress={reset} />
      <Button label={busy ? t("Đang lưu…", "Saving…") : t("Lưu thay đổi", "Save changes")} disabled={busy} onPress={() => void save()} />
    </View>}
  </View>;
}

function PermissionCheck({ label, person, checked, disabled, showLabel, onPress }: {
  label: string; person: string; checked: boolean; disabled: boolean; showLabel?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={`${label} · ${person}`}
    accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress}
    style={[s.checkCell, showLabel && s.visibleCheck, disabled && s.locked]}>
    <Icon name={checked ? "check-square" : "square"} size={21} color={checked ? colors.primaryDark : colors.textSoft} />
    {showLabel && <Text numberOfLines={2} style={[s.muted, s.fill]}>{label}</Text>}
  </Pressable>;
}

const s = StyleSheet.create({
  matrix: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 },
  title: { color: colors.text, fontWeight: "800", fontSize: 16, marginBottom: 4 },
  headerRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceMuted, borderRadius: 7, paddingHorizontal: 7, minHeight: 42 },
  memberRow: { borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 2 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: 7, gap: 2 },
  compact: { paddingHorizontal: 0 },
  fill: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontWeight: "700", fontSize: 13 },
  muted: { color: colors.textSoft, fontSize: 12, lineHeight: 17 },
  role: { width: 125, minHeight: 40, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 3 },
  roleLabel: { color: colors.primaryDark, fontWeight: "700", fontSize: 12, flex: 1 },
  wideScroll: { paddingBottom: 8 },
  permission: { width: 92, textAlign: "center", color: colors.text, fontSize: 12, fontWeight: "700" },
  checkCell: { width: 92, minHeight: 44, alignItems: "center", justifyContent: "center" },
  visibleCheck: { flexDirection: "row", gap: 6, width: "49%", justifyContent: "flex-start", paddingRight: 8 },
  locked: { opacity: 0.55 },
  mobileChecks: { flexDirection: "row", flexWrap: "wrap" },
  dropdown: { marginHorizontal: 8, padding: 5, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  option: { minHeight: 43, paddingHorizontal: 8, flexDirection: "row", gap: 8, alignItems: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 6, paddingTop: 7 },
  error: { color: colors.dangerDark, fontSize: 13 },
});
