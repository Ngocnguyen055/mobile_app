import { useUiCopy } from "../../services/language.ts";
import Icon from "../ui/Icon.tsx";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { CardGrid, MetricCard } from "../ui/Dashboard.tsx";
import ProjectManagementPanel from "./ProjectManagementPanel.tsx";
import { ProjectStamp } from "./ProjectCover.tsx";
import { errorMessage } from "../../utils/errors.ts";

type HubTab = "overview" | "children" | "members";
type ChildFilter = "all" | "assigned";

type Props = {
  project: Project;
  currentUserId: string;
  tab: HubTab;
  onLeft: () => void;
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
  const uiCopy = useUiCopy();
  const tone = branchTones[child._id.charCodeAt(child._id.length - 1) % branchTones.length] ?? "leaf";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={child.accessible ? uiCopy("{0}, {1} trên {2} công việc hoàn thành", child.name, child.progress.done, child.progress.total) : uiCopy("{0}, ngoài phạm vi truy cập", child.name)}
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
            ? `${child.manager.name} · ${child.manager.role === "DIRECTOR" ? uiCopy("Chủ dự án tổng kiêm nhiệm") : uiCopy("người phụ trách")}`
            : uiCopy("Chưa bổ nhiệm · Chủ dự án tổng phụ trách")}</Text>
        </View>
        <Icon name={child.accessible ? "arrow-up-right" : "lock"} color={colors.textSoft} size={17} />
      </View>
      {child.accessible ? (
        <>
          <View style={s.childFacts}>
            <Text style={s.childMeta}>{child.memberCount} {uiCopy("thành viên")}</Text>
            <Text style={s.childProgressCount}>{child.progress.done}/{child.progress.total} {uiCopy("hoàn thành")}</Text>
          </View>
          <ProgressBar percent={child.progress.percent} color={tones[tone].ink} />
        </>
      ) : (
        <Text style={s.lockedHint}>{uiCopy("Ngoài phạm vi truy cập")}</Text>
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
  onLeft,
}: Props) {
  const uiCopy = useUiCopy();
  const [filter, setFilter] = useState<ChildFilter>("all");
  const [createVisible, setCreateVisible] = useState(false);
  const [childName, setChildName] = useState("");
  const [managerId, setManagerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState("");
  const children = childSummaries(project);
  const members = orderedProjectMembers(project, currentUserId);
  const managerCandidates = useMemo(() => members.map((member) =>
    memberDisplayRole(project, member) === "DIRECTOR" ? { ...member, name: uiCopy("{0} · Chủ dự án tổng", member.name) } : member
  ), [members, project]);
  const assignedChildren = children.filter((child) => child.accessible);
  const done = assignedChildren.reduce((count, child) => count + child.progress.done, 0);
  const total = assignedChildren.reduce((count, child) => count + child.progress.total, 0);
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
      const message = errorMessage(caught);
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
          onDeleted={onLeft}
          onChanged={onChanged}
          onOpenProject={onOpenProject}
          onError={onError}
        />
      ) : tab === "overview" ? (
        <>
          <CardGrid columns={3}>
            <MetricCard label={uiCopy("Dự án con")} value={children.length} icon="git-branch" tone="plum" onPress={() => onSelectTab("children")} />
            <MetricCard label={uiCopy("Thành viên")} value={project.members.length} icon="users" onPress={() => onSelectTab("members")} />
            <MetricCard label={uiCopy("Việc hoàn thành trong các nhánh bạn xem được")} value={`${done}/${total}`} icon="check-square" tone="ochre"
              progress={total ? Math.round(done / total * 100) : 0} onPress={() => onSelectTab("children")} />
          </CardGrid>
          <View style={s.actionRow}>
            <Pressable accessibilityRole="button" onPress={() => onSelectTab("tasks")} style={s.secondaryAction}>
              <Icon name="check-square" size={16} color={colors.primaryDark} />
              <Text style={s.secondaryActionText}>{uiCopy("Công việc tổng")}</Text>
            </Pressable>
            {project.permissions.createChildren && !project.archived && (
              <Pressable accessibilityRole="button" onPress={() => setCreateVisible(true)} style={s.primaryAction}>
                <Icon name="plus" size={17} color={colors.onWorkspace} />
                <Text style={s.primaryActionText}>{uiCopy("Tạo dự án con")}</Text>
              </Pressable>
            )}
            {(project.permissions.inviteMembers ?? project.permissions.manageMembers) && !project.archived && (
              <Pressable accessibilityRole="button" onPress={() => onSelectTab("members")} style={s.secondaryAction}>
                <Icon name="user-plus" size={16} color={colors.primaryDark} />
                <Text style={s.secondaryActionText}>{uiCopy("Mời thành viên")}</Text>
              </Pressable>
            )}
          </View>
          <View style={s.sectionHeading}>
            <Text style={s.sectionTitle}>{uiCopy("Tiến độ từng dự án")}</Text>
            <Pressable accessibilityRole="button" onPress={() => onSelectTab("children")}>
              <Text style={s.linkText}>{uiCopy("Xem tất cả")}</Text>
            </Pressable>
          </View>
          <CardGrid columns={3} mobileColumns={1} minCardWidth={238}>
            {children.map((child) => (
              <ChildCard
                key={child._id}
                child={child}
                onOpen={() => onOpenProject(child._id)}
              />
            ))}
            {!children.length && (
              <Text style={s.emptyText}>{uiCopy("Chưa có dự án con.")}</Text>
            )}
          </CardGrid>
        </>
      ) : (
        <>
          <View style={s.sectionHeading}>
            <Text style={s.sectionTitle}>{uiCopy("Danh sách dự án con")}</Text>
            {project.permissions.createChildren && !project.archived && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setCreateVisible(true)}
                style={s.primaryAction}
              >
                <Icon name="plus" size={17} color={colors.onWorkspace} />
                <Text style={s.primaryActionText}>{uiCopy("Tạo mới")}</Text>
              </Pressable>
            )}
          </View>
          <View style={s.filters}>
            {([
              ["all", uiCopy("Tất cả ({0})", children.length)],
              ["assigned", uiCopy("Có quyền xem ({0})", assignedChildren.length)],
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
          <CardGrid columns={3} mobileColumns={1} minCardWidth={238}>
            {visibleChildren.map((child) => (
              <ChildCard
                key={child._id}
                child={child}
                onOpen={() => onOpenProject(child._id)}
              />
            ))}
            {!visibleChildren.length && (
              <Text style={s.emptyText}>{uiCopy("Không có dự án phù hợp bộ lọc.")}</Text>
            )}
          </CardGrid>
        </>
      )}

      <Modal
        transparent
        animationType="slide"
        visible={createVisible}
        onRequestClose={closeCreate}
      >
        <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable style={s.backdrop} onPress={closeCreate} accessibilityLabel={uiCopy("Đóng")} />
          <View style={s.modal}>
            <ScrollView
              contentContainerStyle={s.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={s.modalTitle}>{uiCopy("Tạo dự án con")}</Text>
              <Text style={s.modalHint}>{uiCopy("Người được chọn sẽ tham gia dự án con ngay. Bạn có thể chỉ định người phụ trách sau.")}
              </Text>
              <TextInput
                value={childName}
                onChangeText={setChildName}
                editable={!busy}
                placeholder={uiCopy("Tên dự án con")}
                placeholderTextColor={colors.textSoft}
                style={s.input}
              />
              <MemberDropdown
                users={managerCandidates}
                value={managerId}
                onChange={setManagerId}
                disabled={busy}
                label={uiCopy("Chọn người phụ trách (tùy chọn)")}
              />
              {!!managerId && <Pressable accessibilityRole="button" disabled={busy} onPress={() => setManagerId("")} style={s.modalSecondary}>
                <Text style={s.modalSecondaryText}>{uiCopy("Bổ nhiệm sau")}</Text>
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
                  {busy ? uiCopy("Đang tạo…") : uiCopy("Tạo dự án")}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={closeCreate}
                style={s.modalSecondary}
              >
                <Text style={s.modalSecondaryText}>{uiCopy("Hủy")}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
