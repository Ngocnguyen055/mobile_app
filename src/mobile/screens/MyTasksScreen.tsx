import { useUiCopy } from "../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import TaskStatusBadge from "../components/tasks/TaskStatusBadge.tsx";
import Button from "../components/ui/Button.tsx";
import { CompactTable, DetailSheet, MetricCard } from "../components/ui/Dashboard.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import { getMyTasks } from "../services/api/tasks.ts";
import { styles } from "../styles/app.ts";
import { colors, radius } from "../styles/theme.ts";
import type { Task } from "../types/api.ts";
import { formatViDateTime } from "../utils/calendar.ts";

const filters = [["all", "Tất cả"], ["open", "Đang mở"], ["late", "Quá hạn"], ["done", "Hoàn thành"]] as const;
const searchKey = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const projectName = (task: Task) => typeof task.project === "string" ? "" : task.project.name;
const deadline = (task: Task) => task.dueAt ? Date.parse(task.dueAt) : Number.MAX_SAFE_INTEGER;

export default function MyTasksScreen({ onOpenTask, onRegisterRefresh }: {
  onOpenTask: (task: Task) => void;
  /** Lets the parent's pull-to-refresh reuse this screen's own reload. */
  onRegisterRefresh?: (refresh: (() => Promise<unknown>) | null) => void;
}) {
  const uiCopy = useUiCopy();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState(false);
  const [filter, setFilter] = useState<typeof filters[number][0]>("all");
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
  const done = tasks?.filter((task) => task.status === "done").length ?? 0;
  const late = tasks?.filter((task) => effectiveTaskStatus(task) === "overdue").length ?? 0;
  const filterCounts = { all: tasks?.length ?? 0, open: (tasks?.length ?? 0) - done, late, done };
  const matches = (tasks ?? []).filter((task) => {
    if (filter === "open" && task.status === "done") return false;
    if (filter === "done" && task.status !== "done") return false;
    if (filter === "late" && effectiveTaskStatus(task) !== "overdue") return false;
    return searchKey(`${task.title} ${projectName(task)}`).includes(keyword);
  });
  const selected = matches.find((task) => task._id === selectedId);
  const details = selected && <>
    <TaskStatusBadge status={effectiveTaskStatus(selected)} />
    <Text style={styles.muted}>{projectName(selected)}{typeof selected.project !== "string" && selected.project.archived ? uiCopy(" · Đã lưu trữ") : ""}</Text>
    <Text style={styles.muted}>{selected.dueAt ? uiCopy("Hạn · {0}", formatViDateTime(selected.dueAt)) : uiCopy("Chưa đặt hạn")}</Text>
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
      {!!tasks && <View style={local.statRow}>
        <MetricCard dense selected={filter === "all"} label={uiCopy("Được giao")} value={tasks.length} icon="check-square" onPress={() => setFilter("all")} />
        <MetricCard dense selected={filter === "open"} label={uiCopy("Đang mở")} value={tasks.length - done} icon="clock" tone="plum" onPress={() => setFilter("open")} />
        <MetricCard dense selected={filter === "late"} label={uiCopy("Quá hạn")} value={late} icon="alert-circle" tone="clay" onPress={() => setFilter("late")} />
        <MetricCard dense selected={filter === "done"} label={uiCopy("Hoàn thành")} value={done} icon="check-circle" progress={tasks.length ? Math.round(done / tasks.length * 100) : 0} onPress={() => setFilter("done")} />
      </View>}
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={local.chipScroll} contentContainerStyle={local.chipRow}>
        {filters.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: filter === value }}
            onPress={() => setFilter(value)}
            style={[styles.scopeChip, filter === value && styles.activeScopeChip]}
          >
            <Text style={[styles.scopeChipText, filter === value && styles.activeScopeChipText]}>
              {label}{tasks ? ` · ${filterCounts[value]}` : ""}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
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
      {!!matches.length && <View style={[local.results, isLargeScreen && local.wide]}>
        <View style={isLargeScreen && local.master}>
          <CompactTable columns={[{ label: uiCopy("Công việc"), width: 154 }, { label: uiCopy("Dự án"), width: 118 }, { label: uiCopy("Hạn"), width: 103, numeric: true }, { label: uiCopy("Trạng thái"), width: 101 }]}
            rows={matches.map((task) => ({ id: task._id, label: uiCopy("Xem {0}", task.title), selected: task._id === selectedId,
              onPress: () => setSelectedId(task._id), cells: [task.title, projectName(task), task.dueAt ? formatViDateTime(task.dueAt) : uiCopy("Chưa đặt hạn"), <TaskStatusBadge status={effectiveTaskStatus(task)} />] }))} />
        </View>
        {isLargeScreen && <View style={local.detail}>
          <Text accessibilityRole="header" style={styles.heading}>{selected?.title ?? uiCopy("Chi tiết công việc")}</Text>
          {details ?? <Text style={styles.muted}>{uiCopy("Chọn một dòng trong bảng.")}</Text>}
        </View>}
      </View>}
      {!isLargeScreen && selected && <DetailSheet title={selected.title} onClose={() => setSelectedId(undefined)}>{details}</DetailSheet>}
    </>
  );
}

const local = StyleSheet.create({
  statRow: { flexDirection: "row", gap: 8 },
  chipScroll: { flexGrow: 0 },
  chipRow: { gap: 8, paddingRight: 4 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  results: { gap: 16 },
  wide: { flexDirection: "row", alignItems: "flex-start" },
  master: { flex: 1.5, minWidth: 0 },
  detail: { flex: 1, minWidth: 0, gap: 8, padding: 14, borderRadius: radius.card, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
});
