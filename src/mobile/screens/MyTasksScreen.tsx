import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import TaskStatusBadge from "../components/tasks/TaskStatusBadge.tsx";
import { ProjectStamp } from "../components/projects/ProjectCover.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { effectiveTaskStatus } from "../domain/projectPolicy.ts";
import { getMyTasks } from "../services/api/tasks.ts";
import { styles } from "../styles/app.ts";
import { colors, displayFont, tones } from "../styles/theme.ts";
import type { Task } from "../types/api.ts";
import { formatViDateTime } from "../utils/calendar.ts";

const filters = [["all", "Tất cả"], ["open", "Đang mở"], ["late", "Quá hạn"], ["done", "Hoàn thành"]] as const;
const searchKey = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const projectName = (task: Task) => typeof task.project === "string" ? "" : task.project.name;
const deadline = (task: Task) => task.dueAt ? Date.parse(task.dueAt) : Number.MAX_SAFE_INTEGER;

export default function MyTasksScreen({ onOpenTask }: { onOpenTask: (task: Task) => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState(false);
  const [filter, setFilter] = useState<typeof filters[number][0]>("all");
  const [query, setQuery] = useState("");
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

  const keyword = searchKey(query);
  const matches = (tasks ?? []).filter((task) => {
    if (filter === "open" && task.status === "done") return false;
    if (filter === "done" && task.status !== "done") return false;
    if (filter === "late" && effectiveTaskStatus(task) !== "overdue") return false;
    return searchKey(`${task.title} ${projectName(task)}`).includes(keyword);
  });
  return (
    <>
      <View style={local.summary}>
        <ProjectStamp icon="check-square" tone="plum" />
        <View style={local.summaryCopy}>
          <Text accessibilityRole="header" style={local.summaryTitle}>
            {tasks ? `${tasks.length} việc được giao` : "Công việc được giao"}
          </Text>
          {tasks && <Text style={styles.muted}>{tasks.filter((task) => task.status === "done").length} đã hoàn thành</Text>}
        </View>
        <IconButton icon="refresh-cw" label="Làm mới công việc" onPress={() => void load()} busy={loading} />
      </View>
      <View style={styles.projectSearchBox}>
        <Icon name="search" size={18} color={colors.primaryDark} />
        <TextInput
          accessibilityLabel="Tìm theo công việc hoặc dự án"
          placeholder="Tìm công việc hoặc dự án"
          placeholderTextColor={colors.textSoft}
          value={query}
          onChangeText={setQuery}
          style={styles.projectSearchInput}
        />
      </View>
      <View style={styles.wrap}>
        {filters.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: filter === value }}
            onPress={() => setFilter(value)}
            style={[styles.scopeChip, filter === value && styles.activeScopeChip]}
          >
            <Text style={[styles.scopeChipText, filter === value && styles.activeScopeChipText]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!!issue && (
        <EmptyState icon="alert-circle" title="Chưa tải được công việc"
          description={tasks ? "Đang hiển thị dữ liệu đã tải gần nhất." : "Kiểm tra kết nối rồi thử lại."}
          action={{ label: "Thử lại", onPress: () => void load() }}
        />
      )}
      {loading && !tasks && <ActivityIndicator color={colors.primary} accessibilityLabel="Đang tải công việc" />}
      {!loading && !issue && !matches.length && (
        <EmptyState
          icon={tasks?.length ? "search" : "check-square"}
          title={tasks?.length ? "Không có công việc phù hợp" : "Bạn chưa có công việc được giao"}
          action={tasks?.length ? { label: "Xóa bộ lọc", onPress: () => { setFilter("all"); setQuery(""); } } : undefined}
        />
      )}
      {matches.map((task) => (
        <Pressable
          key={task._id}
          accessibilityRole="button"
          onPress={() => onOpenTask(task)}
          style={({ pressed }) => [styles.contactCard, pressed && styles.pressed]}
        >
          <ProjectStamp
            icon={task.status === "done" ? "check-circle" : task.status === "doing" ? "clock" : "check-square"}
            tone={effectiveTaskStatus(task) === "overdue" ? "clay" : task.status === "done" ? "leaf" : "plum"}
            compact
          />
          <View style={styles.contactText}>
            <Text style={styles.strong}>{task.title}</Text>
            <Text style={styles.muted}>
              {projectName(task)}{typeof task.project !== "string" && task.project.archived ? " · Đã lưu trữ" : ""}
            </Text>
            <View style={styles.wrap}>
              <TaskStatusBadge status={effectiveTaskStatus(task)} />
              <Text style={styles.muted}>{task.dueAt ? `Hạn ${formatViDateTime(task.dueAt)}` : "Chưa đặt hạn"}</Text>
              {!!task.dependencies?.length && <Text style={styles.muted}>{task.dependencies.length} ràng buộc</Text>}
            </View>
          </View>
          <Icon name="chevron-right" size={18} />
        </Pressable>
      ))}
    </>
  );
}

const local = StyleSheet.create({
  summary: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14,
    borderWidth: 1, borderLeftWidth: 4, borderColor: colors.border,
    borderLeftColor: tones.plum.ink, borderRadius: 12, backgroundColor: colors.surface,
  },
  summaryCopy: { flex: 1, gap: 2 },
  summaryTitle: { color: colors.text, fontFamily: displayFont, fontWeight: "700", fontSize: 21 },
});
