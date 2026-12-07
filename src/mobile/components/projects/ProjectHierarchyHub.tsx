import Icon from "../ui/Icon.tsx";
import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { createChildProject } from "../../services/api.ts";
import { styles as s } from "../../styles/projectHierarchy.ts";

import {
  memberDisplayRole,
  orderedProjectMembers,
} from "../../domain/projectPolicy.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { Project, ProjectChildSummary } from "../../types/api.ts";
import type { ProjectTab } from "../../types/index.ts";
import MemberDropdown from "../ui/MemberDropdown.tsx";
import ProjectManagementPanel from "./ProjectManagementPanel.tsx";
import ProjectCover, { ProjectStamp } from "./ProjectCover.tsx";

type HubTab = "overview" | "children" | "members";
type ChildFilter = "all" | "assigned";

type Props = {
  project: Project;
  currentUserId: string;
  tab: HubTab;
  onSelectTab: (tab: ProjectTab) => void;
  onChanged: () => Promise<unknown>;
  onOpenProject: (projectId: string) => void;
  onError: (message: string) => void;
};

function childSummaries(project: Project): ProjectChildSummary[] {
  return (project.children || []).filter(
    (child): child is ProjectChildSummary => "managerId" in child,
  );
}

const branchTones = ["leaf", "plum", "ochre", "clay"] as const;

function ProgressBar({ percent, color }: { percent: number; color: string }) {
  return (
    <View style={s.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View
        style={[s.progressFill, { width: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: color }]}
      />
    </View>
  );
}

function ChildCard({
  child,
  onOpen,
}: {
  child: ProjectChildSummary;
  onOpen: () => void;
}) {
  const tone = branchTones[child._id.charCodeAt(child._id.length - 1) % branchTones.length] ?? "leaf";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={child.accessible ? `${child.name}, ${child.progress.done} trên ${child.progress.total} công việc hoàn thành` : `${child.name}, ngoài phạm vi truy cập`}
      disabled={!child.accessible}
      onPress={onOpen}
      style={({ pressed }) => [
        s.childCard,
        { borderLeftColor: tones[tone].ink },
        !child.accessible && s.childCardLocked,
        pressed && child.accessible && s.cardPressed,
      ]}
    >
      <View style={s.childTitleRow}>
        <ProjectStamp icon={child.accessible ? "git-branch" : "lock"} tone={tone} compact />
        <View style={s.childIdentity}>
          <Text numberOfLines={2} style={s.childName}>{child.name}</Text>
          <Text numberOfLines={2} style={s.childMeta}>{child.manager?.name
            ? `${child.manager.name} · ${child.manager.role === "DIRECTOR" ? "Giám đốc kiêm nhiệm" : "Trưởng phòng"}`
            : "Chưa bổ nhiệm · Giám đốc phụ trách"}</Text>
        </View>
        <Icon name={child.accessible ? "arrow-up-right" : "lock"} color={colors.textSoft} size={17} />
      </View>
      {child.accessible ? (
        <>
          <View style={s.childFacts}>
            <Text style={s.childMeta}>{child.memberCount} thành viên</Text>
            <Text style={s.childProgressCount}>{child.progress.done}/{child.progress.total} hoàn thành</Text>
          </View>
          <ProgressBar percent={child.progress.percent} color={tones[tone].ink} />
        </>
      ) : (
        <Text style={s.lockedHint}>Ngoài phạm vi truy cập</Text>
      )}
    </Pressable>
  );
}

export default function ProjectHierarchyHub({
  project,
  currentUserId,
  tab,
  onSelectTab,
  onChanged,
  onOpenProject,
  onError,
}: Props) {
  const [filter, setFilter] = useState<ChildFilter>("all");
  const [createVisible, setCreateVisible] = useState(false);
  const [childName, setChildName] = useState("");
  const [managerId, setManagerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState("");
  const children = childSummaries(project);
  const members = orderedProjectMembers(project, currentUserId);
  const managerCandidates = useMemo(() => members.map((member) =>
    memberDisplayRole(project, member) === "DIRECTOR" ? { ...member, name: `${member.name} · Giám đốc` } : member
  ), [members, project]);
  const assignedChildren = children.filter((child) => child.accessible);
  const visibleChildren =
    filter === "assigned" ? assignedChildren : children;
  const closeCreate = () => {
    if (busy) return;
    setCreateVisible(false);
    setChildName("");
    setManagerId("");
    setCreateError("");
  };
  const createChild = async () => {
    if (busy || !childName.trim()) return;
    setBusy(true);
    setCreateError("");
    try {
      await createChildProject(project._id, { name: childName.trim(), managerId: managerId || undefined, version: project.version });
      setCreateVisible(false);
      setChildName("");
      setManagerId("");
      await onChanged();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setCreateError(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {tab === "members" ? (
        <ProjectManagementPanel
          project={project}
          currentUserId={currentUserId}
          section="members"
          onChanged={onChanged}
          onOpenProject={onOpenProject}
          onError={onError}
        />
      ) : tab === "overview" ? (
        <>
          <ProjectCover kind="hierarchical" style={s.cover}>
            <Text accessibilityRole="header" style={s.coverTitle}>Cấu trúc dự án</Text>
            <View style={s.statsRow}>
              <View style={s.stat}>
                <Text style={s.statValue}>{children.length}</Text>
                <Text style={s.statLabel}>Dự án con</Text>
              </View>
              <View style={s.stat}>
                <Text style={s.statValue}>{project.members.length}</Text>
                <Text style={s.statLabel}>Thành viên</Text>
              </View>
            </View>
          </ProjectCover>
          <View style={s.actionRow}>
            {project.permissions.createChildren && !project.archived && (
              <Pressable accessibilityRole="button" onPress={() => setCreateVisible(true)} style={s.primaryAction}>
                <Icon name="plus" size={17} color={colors.onWorkspace} />
                <Text style={s.primaryActionText}>Tạo dự án con</Text>
              </Pressable>
            )}
            {project.permissions.manageMembers && !project.archived && (
              <Pressable accessibilityRole="button" onPress={() => onSelectTab("members")} style={s.secondaryAction}>
                <Icon name="user-plus" size={16} color={colors.primaryDark} />
                <Text style={s.secondaryActionText}>Mời thành viên</Text>
              </Pressable>
            )}
          </View>
          <View style={s.sectionHeading}>
            <Text style={s.sectionTitle}>Tiến độ từng dự án</Text>
            <Pressable onPress={() => onSelectTab("children")}>
              <Text style={s.linkText}>Xem tất cả</Text>
            </Pressable>
          </View>
          <View style={s.progressList}>
            {children.map((child) => (
              <ChildCard
                key={child._id}
                child={child}
                onOpen={() => onOpenProject(child._id)}
              />
            ))}
            {!children.length && (
              <Text style={s.emptyText}>Chưa có dự án con.</Text>
            )}
          </View>
        </>
      ) : (
        <>
          <View style={s.sectionHeading}>
            <Text style={s.sectionTitle}>Danh sách dự án con</Text>
            {project.permissions.createChildren && !project.archived && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setCreateVisible(true)}
                style={s.primaryAction}
              >
                <Icon name="plus" size={17} color={colors.onWorkspace} />
                <Text style={s.primaryActionText}>Tạo mới</Text>
              </Pressable>
            )}
          </View>
          <View style={s.filters}>
            {([
              ["all", `Tất cả (${children.length})`],
              ["assigned", `Dự án phụ trách (${assignedChildren.length})`],
            ] as const).map(([value, label]) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected: filter === value }}
                onPress={() => setFilter(value)}
                style={[s.filter, filter === value && s.filterSelected]}
              >
                <Text
                  style={[
                    s.filterText,
                    filter === value && s.filterTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={s.childList}>
            {visibleChildren.map((child) => (
              <ChildCard
                key={child._id}
                child={child}
                onOpen={() => onOpenProject(child._id)}
              />
            ))}
            {!visibleChildren.length && (
              <Text style={s.emptyText}>Không có dự án phù hợp bộ lọc.</Text>
            )}
          </View>
        </>
      )}

      <Modal
        transparent
        animationType="slide"
        visible={createVisible}
        onRequestClose={closeCreate}
      >
        <View style={s.overlay}>
          <Pressable style={s.backdrop} onPress={closeCreate} />
          <View style={s.modal}>
            <ScrollView
              contentContainerStyle={s.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={s.modalTitle}>Tạo dự án con</Text>
              <Text style={s.modalHint}>
                Có thể bổ nhiệm sau. Thành viên khác nhận vai trò khi chấp nhận lời mời.
              </Text>
              <TextInput
                value={childName}
                onChangeText={setChildName}
                editable={!busy}
                placeholder="Tên dự án con"
                placeholderTextColor={colors.textSoft}
                style={s.input}
              />
              <MemberDropdown
                users={managerCandidates}
                value={managerId}
                onChange={setManagerId}
                disabled={busy}
                label="Chọn Trưởng phòng (tùy chọn)"
              />
              {!!managerId && <Pressable accessibilityRole="button" disabled={busy} onPress={() => setManagerId("")} style={s.modalSecondary}>
                <Text style={s.modalSecondaryText}>Bổ nhiệm sau</Text>
              </Pressable>}
              {!!createError && (
                <Text style={s.errorText}>{createError}</Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={busy || !childName.trim()}
                onPress={() => void createChild()}
                style={[
                  s.modalPrimary,
                  (busy || !childName.trim()) && s.disabled,
                ]}
              >
                <Text style={s.modalPrimaryText}>
                  {busy ? "Đang tạo…" : "Tạo dự án"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeCreate}
                style={s.modalSecondary}
              >
                <Text style={s.modalSecondaryText}>Hủy</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
