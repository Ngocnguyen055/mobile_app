import { useLanguage, useUiCopy } from "../services/language.ts";
import { memo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import CreateProjectModal from "../components/projects/CreateProjectModal.tsx";
import ProjectDateFilterControl from "../components/projects/ProjectDateFilter.tsx";
import type { ProjectDateFilter } from "../utils/projectList.ts";

import { roleLabels } from "../domain/projectPolicy.ts";
import { styles } from "../styles/app.ts";
import { colors } from "../styles/theme.ts";
import type { FeedStatus } from "../types/index.ts";
import FeedNotice from "../components/ui/FeedNotice.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import ProjectInvitations from "../components/projects/ProjectInvitations.tsx";
import ProjectTrash from "../components/projects/ProjectTrash.tsx";
import type { Project } from "../types/api.ts";
import {
  PROJECTS_PER_PAGE,
  filterProjects,
  orderProjectsNewestFirst,
  projectOwnerDetails,
  projectsForPage,
  type ProjectOwnershipFilter,
} from "../utils/projectList.ts";

type ProjectListScreenProps = {
  projects: Project[];
  status: FeedStatus;
  currentUserId: string;
  search: string;
  ownershipFilter: ProjectOwnershipFilter;
  dateFilter: ProjectDateFilter;
  dateAnchor: string;
  page: number;
  createVisible: boolean;
  creating: boolean;
  projectName: string;
  projectKind: Project["kind"];
  kind: Project["kind"];
  error: string;
  onOpenCreate: () => void;
  onCloseCreate: () => void;
  onSearchChange: (value: string) => void;
  onOwnershipFilterChange: (value: ProjectOwnershipFilter) => void;
  onDateFilterChange: (filter: ProjectDateFilter, anchor: string) => void;
  onPageChange: (page: number) => void;
  onProjectNameChange: (value: string) => void;
  onProjectKindChange: (kind: Project["kind"]) => void;
  onKindChange: (kind: Project["kind"]) => void;
  onRefresh: () => void;
  onOpenProject: (projectId: string) => void;
  onInvitationsChanged: () => Promise<unknown>;
  onCreateProject: () => void;
};

const ownershipOptions: ReadonlyArray<{
  value: ProjectOwnershipFilter;
  label: string;
}> = [
    { value: "all", label: "Tất cả" },
    { value: "owned", label: "Dự án của bạn" },
    { value: "other", label: "Dự án khác" },
  ];

const projectKinds = [
  { value: "independent", label: "Dự án" },
  { value: "hierarchical", label: "Nhóm dự án" },
] as const;

function ProjectListScreen({
  projects,
  status,
  currentUserId,
  search,
  ownershipFilter,
  dateFilter,
  dateAnchor,
  page,
  createVisible,
  creating,
  projectName,
  projectKind,
  kind,
  error,
  onOpenCreate,
  onCloseCreate,
  onSearchChange,
  onOwnershipFilterChange,
  onDateFilterChange,
  onPageChange,
  onProjectNameChange,
  onProjectKindChange,
  onKindChange,
  onRefresh,
  onOpenProject,
  onInvitationsChanged,
  onCreateProject,
}: ProjectListScreenProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const [filterExpanded, setFilterExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openTrees, setOpenTrees] = useState<string[]>([]);
  const rootProjects = projects.filter((project) => !project.parentProject);
  const topLevelProjects = rootProjects.filter((project) => (project.kind || "independent") === kind);
  const activeDateAnchor = dateAnchor && !Number.isNaN(new Date(dateAnchor).getTime()) ? new Date(dateAnchor) : new Date();
  const filteredProjects = filterProjects(
    topLevelProjects,
    search,
    ownershipFilter,
    currentUserId,
    dateFilter,
    activeDateAnchor,
  );
  const projectDotRows = filterProjects(
    topLevelProjects,
    search,
    ownershipFilter,
    currentUserId,
  );
  const orderedProjects = orderProjectsNewestFirst(filteredProjects);
  const pagination = projectsForPage(orderedProjects, page);
  const ownershipLabel =
    ownershipOptions.find((option) => option.value === ownershipFilter)?.label ||
    ownershipOptions[0].label;

  const filtersActive = ownershipFilter !== "all" || dateFilter !== "all";
  const toggleTree = (id: string) => setOpenTrees((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const childProjects = (id: string) => projects.filter((item) => item.parentProject === id);

  return (
    <>
      <View style={local.toolbar}>
        <View accessibilityRole="tablist" accessibilityLabel={uiCopy("Loại dự án")} style={local.kindTabs}>
          {projectKinds.map(({ value, label }) => {
            const selected = kind === value;
            const total = rootProjects.filter((project) => (project.kind || "independent") === value).length;
            return (
              <Pressable key={value} accessibilityRole="tab" accessibilityLabel={status.ready ? `${uiCopy(label)}, ${total}` : uiCopy(label)}
                accessibilityState={{ selected }} onPress={() => { onKindChange(value); onPageChange(0); }}
                style={({ pressed }) => [local.kindTab, pressed && styles.pressed]}>
                <Text style={[local.kindLabel, selected && local.kindLabelActive]}>
                  {uiCopy(label)}{status.ready ? ` ${total}` : ""}
                </Text>
                <View style={[local.kindIndicator, selected && local.kindIndicatorActive]} />
              </Pressable>
            );
          })}
        </View>
        <View>
          <IconButton icon="filter" label={uiCopy("Bộ lọc dự án")} onPress={() => setFiltersOpen(!filtersOpen)} />
          {filtersActive && <View pointerEvents="none" style={local.filterDot} />}
        </View>
        <ProjectTrash onRestored={onRefresh} />
        <IconButton icon="plus" label={uiCopy("Tạo dự án")} onPress={() => { onProjectKindChange(kind); onOpenCreate(); }} />
      </View>
      <ProjectInvitations onJoined={async (joinedKind) => {
        onKindChange(joinedKind);
        onPageChange(0);
        await onInvitationsChanged();
      }} />
      <View style={styles.projectSearchBox}>
        <Icon name="search" color={colors.textSoft} size={18} />
        <TextInput
          accessibilityLabel={uiCopy("Tìm kiếm dự án")}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={onSearchChange}
          placeholder={uiCopy("Tìm dự án...")}
          placeholderTextColor={colors.textSoft}
          returnKeyType="search"
          style={styles.projectSearchInput}
          value={search}
        />
        {!!search && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiCopy("Xóa nội dung tìm kiếm")}
            hitSlop={8}
            onPress={() => onSearchChange("")}
            style={styles.projectSearchClear}
          >
            <Icon name="x" size={16} />
          </Pressable>
        )}
      </View>
      {(filtersOpen || filtersActive) && <View style={styles.projectFiltersRow}>
        <View style={styles.projectFilterDropdown}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiCopy("Lọc theo quyền sở hữu: {0}", uiCopy(ownershipLabel))}
            accessibilityState={{ expanded: filterExpanded }}
            onPress={() => setFilterExpanded((current) => !current)}
            style={styles.projectFilterButton}
          >
            <Icon name="sliders" size={15} color={colors.textSoft} />
            <Text numberOfLines={1} style={styles.projectFilterButtonText}>
              {uiCopy(ownershipLabel)}
            </Text>
            <Icon name={filterExpanded ? "chevron-up" : "chevron-down"} size={16} />
          </Pressable>
          {filterExpanded && (
            <View style={styles.projectFilterMenu}>
              {ownershipOptions.map((option) => {
                const selected = option.value === ownershipFilter;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      onOwnershipFilterChange(option.value);
                      setFilterExpanded(false);
                    }}
                    style={[
                      styles.projectFilterOption,
                      selected && styles.projectFilterOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.projectFilterOptionText,
                        selected && styles.projectFilterOptionTextSelected,
                      ]}
                    >
                      {uiCopy(option.label)}
                    </Text>
                    {selected && <Text style={styles.projectFilterCheck}>✓</Text>}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
        <ProjectDateFilterControl
          dateFilter={dateFilter}
          dateAnchor={dateAnchor}
          projectDotRows={projectDotRows}
          onDateFilterChange={onDateFilterChange}
          onOpen={() => setFilterExpanded(false)}
        />
      </View>}
      <FeedNotice subject={uiCopy("danh sách dự án")} status={status} onRetry={onRefresh} />
      {!!pagination.items.length && <View>{pagination.items.map((item) => {
        const children = childProjects(item._id);
        const open = openTrees.includes(item._id);
        const meta = [uiCopy(roleLabels[item.myRole]), children.length ? t(`${children.length} nhánh`, `${children.length} subproject${children.length === 1 ? "" : "s"}`) : "",
          item.archived ? uiCopy("Đã lưu trữ") : ""].filter(Boolean).join(" · ");
        return (
          <View key={item._id}>
            <View style={local.row}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}. ${meta}`} onPress={() => onOpenProject(item._id)}
                style={({ pressed }) => [local.rowMain, pressed && local.pressed]}>
                <Icon name={children.length || item.kind === "hierarchical" ? "layers" : "folder"} size={22} color={colors.text} />
                <View style={local.rowCopy}>
                  <Text style={[local.rowTitle, item.archived && local.archived]}>{item.name}</Text>
                  <Text style={local.rowMeta}>{meta}</Text>
                  {item.owner !== currentUserId && <Text numberOfLines={1} style={local.rowMeta}>
                    {uiCopy("Chủ dự án:") + " "}{projectOwnerDetails(item)?.name || uiCopy("Không xác định")}
                    {" · "}{projectOwnerDetails(item)?.email || uiCopy("Chưa có email")}
                  </Text>}
                </View>
              </Pressable>
              {!!children.length && (
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                  accessibilityLabel={open ? t(`Thu gọn nhánh của ${item.name}`, `Collapse ${item.name}`) : t(`Xem nhánh của ${item.name}`, `Show subprojects of ${item.name}`)}
                  onPress={() => toggleTree(item._id)} style={({ pressed }) => [local.toggle, pressed && local.pressed]}>
                  <Icon name={open ? "chevron-up" : "chevron-down"} size={22} color={colors.text} />
                </Pressable>
              )}
            </View>
            {open && children.map((child) => (
              <Pressable key={child._id} accessibilityRole="button"
                accessibilityLabel={`${child.name}. ${uiCopy(roleLabels[child.myRole])}`} onPress={() => onOpenProject(child._id)}
                style={({ pressed }) => [local.childRow, pressed && local.pressed]}>
                <Icon name="folder" size={20} color={colors.textSoft} />
                <View style={local.rowCopy}>
                  <Text style={[local.rowTitle, child.archived && local.archived]}>{child.name}</Text>
                  <Text style={local.rowMeta}>{uiCopy(roleLabels[child.myRole])}{child.archived ? ` · ${uiCopy("Đã lưu trữ")}` : ""}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        );
      })}</View>}
      {status.ready && !topLevelProjects.length && (
        <EmptyState icon="folder" title={uiCopy("Chưa có dự án")} description={uiCopy("Tạo dự án đầu tiên để bắt đầu cộng tác.")} />
      )}
      {!!topLevelProjects.length && !filteredProjects.length && (
        <EmptyState
          icon="search"
          title={uiCopy("Không tìm thấy dự án")}
          description={uiCopy("Thử từ khóa khác hoặc xóa bộ lọc.")}
          action={{ label: uiCopy("Xóa bộ lọc"), onPress: () => {
            onSearchChange("");
            onOwnershipFilterChange("all");
            onDateFilterChange("all", "");
          } }}
        />
      )}
      {filteredProjects.length > PROJECTS_PER_PAGE && (
        <View style={styles.pagination}>
          <Pressable
            accessibilityLabel={uiCopy("Trang dự án trước")}
            disabled={pagination.page === 0}
            onPress={() => onPageChange(Math.max(0, pagination.page - 1))}
            style={[
              styles.pageButton,
              pagination.page === 0 && styles.disabled,
            ]}
          >
            <Text style={styles.pageArrow}>‹</Text>
          </Pressable>
          <Text style={styles.pageLabel}>
            {uiCopy("Trang {0} / {1}", pagination.page + 1, pagination.pageCount)}
          </Text>
          <Pressable
            accessibilityLabel={uiCopy("Trang dự án tiếp theo")}
            disabled={pagination.page >= pagination.pageCount - 1}
            onPress={() =>
              onPageChange(
                Math.min(pagination.pageCount - 1, pagination.page + 1),
              )
            }
            style={[
              styles.pageButton,
              pagination.page >= pagination.pageCount - 1 && styles.disabled,
            ]}
          >
            <Text style={styles.pageArrow}>›</Text>
          </Pressable>
        </View>
      )}
      <CreateProjectModal
        createVisible={createVisible}
        creating={creating}
        projectName={projectName}
        projectKind={projectKind}
        error={error}
        onCloseCreate={onCloseCreate}
        onProjectNameChange={onProjectNameChange}
        onProjectKindChange={onProjectKindChange}
        onCreateProject={onCreateProject}
      />
    </>
  );
}

const local = StyleSheet.create({
  toolbar: { flexDirection: "row", alignItems: "center", marginRight: -8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  kindTabs: { flex: 1, flexDirection: "row", gap: 16 },
  kindTab: { minHeight: 48, justifyContent: "flex-end" },
  kindLabel: { color: colors.textSoft, fontSize: 15, lineHeight: 20, fontWeight: "500", paddingBottom: 10 },
  kindLabelActive: { color: colors.primary, fontWeight: "700" },
  kindIndicator: { height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: "transparent" },
  kindIndicatorActive: { backgroundColor: colors.primary },
  filterDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  rowMain: { flex: 1, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 10 },
  childRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8, paddingLeft: 20,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  rowMeta: { color: colors.textSoft, fontSize: 14, lineHeight: 20 },
  archived: { color: colors.textSoft },
  toggle: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: colors.surfaceMuted },
});

export default memo(ProjectListScreen);
