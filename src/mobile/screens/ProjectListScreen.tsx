import { useLanguage, useUiCopy } from "../services/language.ts";
import { memo, useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import CreateProjectModal from "../components/projects/CreateProjectModal.tsx";
import ProjectDateFilterControl from "../components/projects/ProjectDateFilter.tsx";
import type { ProjectDateFilter } from "../utils/projectList.ts";

import { roleLabels } from "../domain/projectPolicy.ts";
import { styles } from "../styles/app.ts";
import { colors, tones } from "../styles/theme.ts";
import type { FeedStatus } from "../types/index.ts";
import FeedNotice from "../components/ui/FeedNotice.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { CardGrid } from "../components/ui/Dashboard.tsx";
import ProjectInvitations from "../components/projects/ProjectInvitations.tsx";
import ProjectTrash from "../components/projects/ProjectTrash.tsx";
import ProjectCover, { ProjectStamp } from "../components/projects/ProjectCover.tsx";
import type { Project } from "../types/api.ts";
import {
  formatViDate
} from "../utils/calendar.ts";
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
  { value: "independent", label: "Dự án", icon: "bookmark", tone: "plum" },
  { value: "hierarchical", label: "Nhóm dự án", icon: "layers", tone: "leaf" },
] as const;

function OwnerDetails({
  project,
  currentUserId,
}: {
  project: Project;
  currentUserId: string;
}) {
  const uiCopy = useUiCopy();
  if (project.owner === currentUserId) return null;
  const owner = projectOwnerDetails(project);
  return (
    <View style={styles.projectOwnerBlock}>
      <Text numberOfLines={1} style={styles.projectOwnerName}>{uiCopy("Chủ dự án:") + " "}{owner?.name || uiCopy("Không xác định")}
      </Text>
      <Text numberOfLines={1} style={styles.projectOwnerEmail}>
        {owner?.email || uiCopy("Chưa có email")}
      </Text>
    </View>
  );
}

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
  const rootProjects = projects.filter((project) => !project.parentProject);
  const topLevelProjects = rootProjects.filter((project) => (project.kind || "independent") === kind);
  const activeProjects = topLevelProjects.filter((project) => !project.archived).length;
  const appearance = projectKinds.find((option) => option.value === kind) ?? projectKinds[0];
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

  return (
    <>
      <View accessibilityRole="tablist" accessibilityLabel={uiCopy("Loại dự án")} style={styles.projectKindTabs}>
        {projectKinds.map(({ value, label, icon, tone }) => {
          const selected = kind === value;
          const total = rootProjects.filter((project) => (project.kind || "independent") === value).length;
          return (
            <Pressable key={value} accessibilityRole="tab" accessibilityLabel={uiCopy(label)}
              accessibilityState={{ selected }} onPress={() => { onKindChange(value); onPageChange(0); }}
              style={({ pressed }) => [styles.projectKindTab, selected && { backgroundColor: tones[tone].paper, borderBottomColor: tones[tone].ink }, pressed && styles.pressed]}>
              <Icon name={icon} size={17} color={selected ? tones[tone].ink : colors.textSoft} />
              <Text style={[styles.projectKindTabLabel, selected && { color: tones[tone].ink }]}>{uiCopy(label)}</Text>
              {status.ready && <Text style={[styles.projectKindCount, selected && { color: tones[tone].ink }]}>{total}</Text>}
            </Pressable>
          );
        })}
      </View>
      <ProjectCover kind={kind} style={styles.projectCover}>
        <View style={styles.projectCoverContent}>
          <Text accessibilityRole="header" style={styles.projectCoverTitle}>{kind === "independent" ? uiCopy("Dự án") : uiCopy("Nhóm dự án")}</Text>
          {status.ready && <Text style={styles.projectCoverSummary}>
            {t(`${activeProjects} dự án đang hoạt động`, `${activeProjects} active project${activeProjects === 1 ? "" : "s"}`)}
          </Text>}
          <Pressable accessibilityRole="button"
            onPress={() => { onProjectKindChange(kind); onOpenCreate(); }}
            style={({ pressed }) => [styles.projectCoverButton, { backgroundColor: tones[appearance.tone].paper }, pressed && styles.pressed]}>
            <Icon name="plus" color={tones[appearance.tone].ink} size={18} />
            <Text style={[styles.projectCoverButtonLabel, { color: tones[appearance.tone].ink }]}>{uiCopy("Tạo dự án")}</Text>
          </Pressable>
        </View>
      </ProjectCover>
      <ProjectInvitations onJoined={async (joinedKind) => {
        onKindChange(joinedKind);
        onPageChange(0);
        await onInvitationsChanged();
      }} />
      <View style={styles.projectSearchBox}>
        <Icon name="search" color={colors.primaryDark} size={18} />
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
      <View style={styles.projectFiltersRow}>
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
      </View>
      <View style={styles.sectionHeadingRow}>
        <Text accessibilityRole="header" style={styles.projectSectionTitle}>{uiCopy("Danh sách dự án")}</Text>
        <View style={styles.projectTitleRow}>
          <ProjectTrash onRestored={onRefresh} />
          <IconButton icon="refresh-cw" label={uiCopy("Làm mới dự án")} onPress={onRefresh} busy={status.refreshing} />
        </View>
      </View>
      <FeedNotice subject={uiCopy("danh sách dự án")} status={status} onRetry={onRefresh} />
      {!!pagination.items.length && <CardGrid columns={3} mobileColumns={1} minCardWidth={248}>{pagination.items.map((item) => (
        <Pressable
          key={item._id}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.projectCard,
            pressed && styles.cardPressed,
          ]}
          onPress={() => onOpenProject(item._id)}
        >
          <ProjectStamp icon={appearance.icon} tone={appearance.tone} />
          <View style={styles.projectBody}>
            <Text style={styles.projectRowTitle}>{item.name}</Text>
            <Text style={styles.muted}>{uiCopy(roleLabels[item.myRole])}{item.createdAt ? ` · ${formatViDate(item.createdAt)}` : ""}</Text>
            {!!item.description && (
              <Text numberOfLines={2} style={styles.projectDescription}>
                {item.description}
              </Text>
            )}
            <OwnerDetails project={item} currentUserId={currentUserId} />
            <View
              style={[styles.statusPill, item.archived && styles.archivedPill]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  item.archived && styles.archivedPillText,
                ]}
              >
                {item.archived ? uiCopy("Đã lưu trữ") : uiCopy("Đang hoạt động")}
              </Text>
            </View>
          </View>
          <Icon name="chevron-right" size={18} />
        </Pressable>
      ))}</CardGrid>}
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
            Trang {pagination.page + 1} / {pagination.pageCount}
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

export default memo(ProjectListScreen);
