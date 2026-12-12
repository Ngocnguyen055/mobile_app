import { useLanguage, useUiCopy } from "../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import TaskStatusBadge from "../components/tasks/TaskStatusBadge.tsx";
import Button from "../components/ui/Button.tsx";
import { CompactTable, DetailSheet } from "../components/ui/Dashboard.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { effectiveTaskStatus, taskStatusLabels } from "../domain/projectPolicy.ts";
import { getMyTasks } from "../services/api/tasks.ts";
import { styles } from "../styles/app.ts";
import { colors, radius, spacing, tones } from "../styles/theme.ts";
import type { Task } from "../types/api.ts";
import { formatViDateTime } from "../utils/calendar.ts";
import { taskFilterCounts, taskProjectSource } from "../utils/myTasks.ts";

const filters = [
  { value: "all", label: "Tất cả", icon: "layers", ink: colors.primaryDark, paper: colors.primarySoft },
  { value: "open", label: "Đang mở", icon: "clock", ...tones.ochre },
  { value: "late", label: "Quá hạn", icon: "alert-circle", ink: colors.dangerDark, paper: colors.dangerSoft },
  { value: "done", label: "Hoàn thành", icon: "check-circle", ...tones.leaf },
] as const;
const projectKinds = {
  standalone: { label: ["Dự án riêng", "Standalone project"], icon: "folder" },
  child: { label: ["Dự án con", "Subproject"], icon: "git-branch" },
  group: { label: ["Nhóm dự án", "Program"], icon: "layers" },
  project: { label: ["Dự án", "Project"], icon: "folder" },
} as const;

type ProjectSource = { name: string; kind: keyof typeof projectKinds; label: string; groupLabel?: string };

function ProjectSourceInfo({ source }: { source: ProjectSource }) {
  const child = source.kind === "child";
  return (
    <View style={local.projectMeta}>
      <View style={local.projectIcon}>
        <Icon name={projectKinds[source.kind].icon} size={15} color={child ? colors.primaryDark : colors.textSoft} />
      </View>
      <View style={local.projectCopy}>
        <Text style={[styles.muted, local.projectName]}>
          <Text style={[local.projectKind, child && local.childProjectKind]}>{source.label}</Text>{" · "}{source.name}
        </Text>
        {!!source.groupLabel && <Text style={styles.muted}>{source.groupLabel}</Text>}
      </View>
    </View>
  );
}

const searchKey = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const deadline = (task: Task) => task.dueAt ? Date.parse(task.dueAt) : Number.MAX_SAFE_INTEGER;

export default function MyTasksScreen({ onOpenTask, onRegisterRefresh }: {
  onOpenTask: (task: Task) => void;
  /** Lets the parent's pull-to-refresh reuse this screen's own reload. */
  onRegisterRefresh?: (refresh: (() => Promise<unknown>) | null) => void;
}) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState(false);
  const [filter, setFilter] = useState<typeof filters[number]["value"]>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const request = useRef(0);
  const load = useCallback(async () => {
    const revision = ++request.current;
    setLoading(true);
    setIssue(false);
    try {
      const rows = await getMyTasks();
      if (revision === request.current)
        setTasks(rows.sort((a, b) => deadline(a) - deadline(b) || a.title.localeCompare(b.title, "vi")));
    } catch {
      if (revision === request.current) setIssue(true);
    } finally {
      if (revision === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]);
  useEffect(() => {
    onRegisterRefresh?.(load);
    return () => onRegisterRefresh?.(null);
  }, [load, onRegisterRefresh]);

  const keyword = searchKey(query);
  const now = Date.now();
  const filterCounts = taskFilterCounts(tasks ?? [], now);
  const matches = (tasks ?? [])
    .map((task) => ({ task, source: taskProjectSource(task.project) }))
    .filter(({ task, source }) => {
      if (filter === "open" && task.status === "done") return false;
      if (filter === "done" && task.status !== "done") return false;
      if (filter === "late" && effectiveTaskStatus(task, now) !== "overdue") return false;
      return searchKey(`${task.title} ${source?.name ?? ""} ${source?.groupName ?? ""}`).includes(keyword);
    })
    .map(({ task, source }) => {
      if (!source) return { task, project: undefined };
      const [vi, en] = projectKinds[source.kind].label;
      const project: ProjectSource = {
        name: source.name + (source.archived ? uiCopy(" · Đã lưu trữ") : ""),
        kind: source.kind,
        label: t(vi, en),
        groupLabel: source.groupName ? `${t("Nhóm dự án", "Program")} · ${source.groupName}` : undefined,
      };
      return { task, project };
    });
  const selectedRow = matches.find(({ task }) => task._id === selectedId);
  const selected = selectedRow?.task;
  const dueLabel = (task: Task) => task.dueAt ? uiCopy("Hạn · {0}", formatViDateTime(task.dueAt)) : uiCopy("Chưa đặt hạn");
  const rowLabel = (task: Task, project?: ProjectSource) => {
    const source = project ? `${project.label} ${project.name}` : "";
    return [uiCopy("Xem {0}", task.title), source, project?.groupLabel, dueLabel(task), uiCopy(taskStatusLabels[effectiveTaskStatus(task, now)])]
      .filter(Boolean).join(". ");
  };
  const details = selected && <>
    <TaskStatusBadge status={effectiveTaskStatus(selected, now)} />
    {selectedRow?.project && <ProjectSourceInfo source={selectedRow.project} />}
    <Text style={styles.muted}>{dueLabel(selected)}</Text>
    {!!selected.description && <Text style={styles.subtitle}>{selected.description}</Text>}
    {!!selected.dependencies?.length && <Text style={styles.muted}>{selected.dependencies.length} {uiCopy("ràng buộc")}</Text>}
    <Button label={uiCopy("Mở công việc")} icon="arrow-up-right" onPress={() => { setSelectedId(undefined); onOpenTask(selected); }} />
  </>;
  return (
    <>
      <View style={local.heading}>
        <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Công việc được giao")}</Text>
        <IconButton icon="refresh-cw" label={uiCopy("Làm mới công việc")} onPress={() => void load()} busy={loading} />
      </View>
      <View style={styles.projectSearchBox}>
        <Icon name="search" size={18} color={colors.primaryDark} />
        <TextInput
          accessibilityLabel={uiCopy("Tìm theo công việc hoặc dự án")}
          placeholder={uiCopy("Tìm công việc hoặc dự án")}
          placeholderTextColor={colors.textSoft}
          value={query}
          onChangeText={setQuery}
          style={styles.projectSearchInput}
        />
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={uiCopy("Lọc công việc")} style={local.filterRow}>
        {filters.map(({ value, label, icon, ink, paper }) => {
          const active = filter === value;
          const name = uiCopy(label);
          const count = tasks ? filterCounts[value] : null;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={count === null ? name : `${name}, ${count}`}
              accessibilityState={{ checked: active }}
              onPress={() => setFilter(value)}
              style={({ pressed }) => [local.filter, !isLargeScreen && local.phoneFilter,
                !isLargeScreen && fontScale > 1.3 && local.largeTextFilter,
                active && { borderColor: ink, backgroundColor: paper }, pressed && styles.pressed]}
            >
              <View style={[local.filterIcon, { backgroundColor: active ? ink : paper }]}>
                <Icon name={icon} size={15} color={active ? colors.surface : ink} />
              </View>
              <Text style={[local.filterLabel, active && { color: ink }]}>{name}</Text>
              {count !== null && <Text style={[local.filterCount, { color: ink }]}>{count}</Text>}
            </Pressable>
          );
        })}
      </View>
      {!!issue && (
        <EmptyState icon="alert-circle" title={uiCopy("Chưa tải được công việc")}
          description={tasks ? uiCopy("Đang hiển thị dữ liệu đã tải gần nhất.") : uiCopy("Kiểm tra kết nối rồi thử lại.")}
          action={{ label: uiCopy("Thử lại"), onPress: () => void load() }}
        />
      )}
      {loading && !tasks && <ActivityIndicator color={colors.primary} accessibilityLabel={uiCopy("Đang tải công việc")} />}
      {!loading && !issue && !matches.length && (
        <EmptyState
          icon={tasks?.length ? "search" : "check-square"}
          title={tasks?.length ? uiCopy("Không có công việc phù hợp") : uiCopy("Bạn chưa có công việc được giao")}
          action={tasks?.length ? { label: uiCopy("Xóa bộ lọc"), onPress: () => { setFilter("all"); setQuery(""); } } : undefined}
        />
      )}
      {!!matches.length && (isLargeScreen ? (
        <View style={local.wide}>
          <View style={local.master}>
            <CompactTable columns={[{ label: uiCopy("Công việc"), width: 154 }, { label: uiCopy("Dự án"), width: 174 }, { label: uiCopy("Hạn"), width: 103, numeric: true }, { label: uiCopy("Trạng thái"), width: 101 }]}
              rows={matches.map(({ task, project }) => ({ id: task._id, label: rowLabel(task, project), selected: task._id === selectedId,
                onPress: () => setSelectedId(task._id), cells: [task.title, project && <ProjectSourceInfo source={project} />, task.dueAt ? formatViDateTime(task.dueAt) : uiCopy("Chưa đặt hạn"), <TaskStatusBadge status={effectiveTaskStatus(task, now)} />] }))} />
          </View>
          <View style={local.detail}>
            <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? uiCopy("Chi tiết công việc")}</Text>
            {details ?? <Text style={styles.muted}>{uiCopy("Chọn một dòng trong bảng.")}</Text>}
          </View>
        </View>
      ) : (
        <View style={local.taskList}>
          {matches.map(({ task, project }) => {
            const due = dueLabel(task);
            const status = effectiveTaskStatus(task, now);
            return (
              <Pressable key={task._id} accessibilityRole="button" accessibilityLabel={rowLabel(task, project)} onPress={() => setSelectedId(task._id)}
                style={({ pressed }) => [local.taskRow, pressed && local.taskRowPressed]}>
                <View style={local.taskCopy}>
                  <Text style={styles.strong}>{task.title}</Text>
                  {project && <ProjectSourceInfo source={project} />}
                  <View style={local.taskMeta}>
                    <Icon name="calendar" size={15} />
                    <Text style={[styles.muted, local.metaText]}>{due}</Text>
                  </View>
                  <View style={local.taskMeta}>
                    <TaskStatusBadge status={status} />
                  </View>
                </View>
                <Icon name="chevron-right" size={18} />
              </Pressable>
            );
          })}
        </View>
      ))}
      {!isLargeScreen && selected && <DetailSheet title={selected.title} onClose={() => setSelectedId(undefined)}>{details}</DetailSheet>}
    </>
  );
}

const local = StyleSheet.create({
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filter: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 7,
    borderWidth: 1, borderRadius: radius.control, borderColor: colors.border, backgroundColor: colors.surface },
  phoneFilter: { flexBasis: "45%", flexGrow: 1, minWidth: 0 },
  largeTextFilter: { flexBasis: "100%" },
  filterIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  filterLabel: { flexGrow: 1, flexShrink: 1, color: colors.text, fontSize: 13, fontWeight: "700" },
  filterCount: { fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  taskList: { gap: 8 },
  taskRow: { flexDirection: "row", alignItems: "center", minHeight: spacing.control, gap: spacing.row, padding: spacing.row,
    borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  taskRowPressed: { backgroundColor: colors.primarySoft },
  taskCopy: { flex: 1, minWidth: 0, gap: 4 },
  projectMeta: { flexDirection: "row", alignItems: "flex-start", gap: 6, maxWidth: "100%" },
  projectIcon: { paddingTop: 2 },
  projectCopy: { flexShrink: 1, minWidth: 0 },
  projectName: { color: colors.text, fontSize: 13 },
  projectKind: { color: colors.textSoft, fontWeight: "700" },
  childProjectKind: { color: colors.primaryDark },
  taskMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { flexShrink: 1 },
  wide: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  master: { flex: 1.5, minWidth: 0 },
  detail: { flex: 1, minWidth: 0, gap: 8, padding: 14, borderRadius: radius.card, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
});
