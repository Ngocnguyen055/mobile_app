import { useLanguage, useUiCopy } from "../services/language.ts";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { taskWorkflowStatuses } from "../../shared/taskDependencyProgress.ts";
import TaskStatusGlyph from "../components/tasks/TaskStatusGlyph.tsx";
import Button from "../components/ui/Button.tsx";
import { useDialog } from "../components/ui/DialogProvider.tsx";
import DraftInput from "../components/ui/DraftInput.tsx";
import EmptyState from "../components/ui/EmptyState.tsx";
import Icon from "../components/ui/Icon.tsx";
import IconButton from "../components/ui/IconButton.tsx";
import { effectiveTaskStatus, taskStatusLabels } from "../domain/projectPolicy.ts";
import { getMyTasks } from "../services/api/tasks.ts";
import { styles } from "../styles/app.ts";
import { colors, displayFont, radius, spacing } from "../styles/theme.ts";
import type { Task } from "../types/api.ts";
import { formatViDate, formatViDateTime, formatViTime } from "../utils/calendar.ts";
import {
  compareMyTasksNewestFirst,
  groupMyTasks,
  matchesMyTaskFilter,
  myTasksForPage,
  taskFilterCounts,
  taskProjectSource,
  type MyTaskFilter,
  type MyTaskSection,
} from "../utils/myTasks.ts";

const filters: ReadonlyArray<readonly [MyTaskFilter, string]> = [
  ["all", "Tất cả"],
  ["open", "Đang mở"],
  ...taskWorkflowStatuses.map((status) => [status, status === "done" ? "Đã xong" : taskStatusLabels[status]] as const),
  ["late", taskStatusLabels.overdue],
  ["important", "Quan trọng"],
];
const sectionTitles: Record<MyTaskSection, readonly [string, string]> = {
  overdue: ["Quá hạn", "Overdue"],
  today: ["Hôm nay", "Today"],
  tomorrow: ["Ngày mai", "Tomorrow"],
  upcoming: ["Sắp tới", "Upcoming"],
  noDue: ["Chưa có hạn", "No due date"],
  done: ["Đã xong", "Done"],
};

const searchKey = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
const deadline = (task: Task) => task.dueAt ? Date.parse(task.dueAt) : Number.MAX_SAFE_INTEGER;

type TaskListSection = MyTaskSection | "all";
type PagedTaskSection = "all" | "overdue" | "done";
type TaskRow = { task: Task; source: ReturnType<typeof taskProjectSource> };

export type MyTasksSession = {
  filter: MyTaskFilter;
  query: string;
  searchOpen: boolean;
  pages: Readonly<Record<PagedTaskSection, number>>;
};

const firstPages: MyTasksSession["pages"] = { all: 0, overdue: 0, done: 0 };

export default function MyTasksScreen({ onOpenTask, onScrollToSection, onRegisterRefresh, session }: {
  onOpenTask: (task: Task) => void;
  onScrollToSection: (offset: number) => void;
  session: RefObject<MyTasksSession | null>;
  /** Lets the parent's pull-to-refresh reuse this screen's own reload. */
  onRegisterRefresh?: (refresh: (() => Promise<unknown>) | null) => void;
}) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const { show: showDialog } = useDialog();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState(false);
  const [filter, setFilter] = useState(() => session.current?.filter ?? "all");
  const [query, setQuery] = useState(() => session.current?.query ?? "");
  const [searchOpen, setSearchOpen] = useState(() => session.current?.searchOpen ?? false);
  const [pages, setPages] = useState(() => ({ ...firstPages, ...session.current?.pages }));
  const searchInput = useRef<TextInput>(null);
  const sectionOffsets = useRef<Partial<Record<PagedTaskSection, number>>>({});
  const request = useRef(0);
  useEffect(() => {
    session.current = { filter, query, searchOpen, pages };
  }, [session, filter, query, searchOpen, pages]);
  const load = useCallback(async () => {
    const revision = ++request.current;
    setLoading(true);
    setIssue(false);
    try {
      const rows = await getMyTasks();
      if (revision === request.current)
        setTasks(rows.sort((a, b) =>
          deadline(a) - deadline(b) || a.title.localeCompare(b.title, "vi") || a._id.localeCompare(b._id),
        ));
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

  const deferredQuery = useDeferredValue(query);
  const keyword = searchKey(deferredQuery);
  const now = Date.now();
  const filterCounts = taskFilterCounts(tasks ?? [], now);
  const indexed = useMemo(() => (tasks ?? []).map((task) => {
    const source = taskProjectSource(task.project);
    return { task, source, status: task.status, dueAt: task.dueAt,
      searchable: searchKey(`${task.title} ${source?.name ?? ""} ${source?.groupName ?? ""}`) };
  }), [tasks]);
  const ordered = useMemo(() => filter === "all"
    ? [...indexed].sort((left, right) => compareMyTasksNewestFirst(left.task, right.task))
    : indexed, [filter, indexed]);
  const rows = ordered.filter(({ task, searchable }) =>
    searchable.includes(keyword) && matchesMyTaskFilter(task, filter, now),
  );
  const sections = filter === "all" ? [{ section: "all" as const, tasks: rows }] : groupMyTasks(rows, now);
  const sectionPages = {
    all: myTasksForPage(filter === "all" ? rows : [], pages.all),
    overdue: myTasksForPage(sections.find(({ section }) => section === "overdue")?.tasks ?? [], pages.overdue),
    done: myTasksForPage(sections.find(({ section }) => section === "done")?.tasks ?? [], pages.done),
  };
  const allPage = sectionPages.all.page;
  const overduePage = sectionPages.overdue.page;
  const donePage = sectionPages.done.page;
  const searchPending = deferredQuery !== query;
  const filterLabel = uiCopy(filters.find(([value]) => value === filter)![1]);

  useEffect(() => {
    if (tasks && (pages.all !== allPage || pages.overdue !== overduePage || pages.done !== donePage)) {
      setPages({ all: allPage, overdue: overduePage, done: donePage });
    }
  }, [tasks, pages, allPage, overduePage, donePage]);

  const changeQuery = (value: string) => {
    if (value === query) return;
    setQuery(value);
    setPages(firstPages);
  };

  const changeFilter = (value: MyTaskFilter) => {
    if (value === filter) return;
    setFilter(value);
    setPages(firstPages);
  };

  const goToPage = (section: PagedTaskSection, nextPage: number) => {
    setPages((current) => ({ ...current, [section]: nextPage }));
    const offset = sectionOffsets.current[section];
    if (offset !== undefined) onScrollToSection(offset);
  };

  const openFilter = () => showDialog(uiCopy("Lọc công việc"), undefined, [
    ...filters.map(([value, label]) => ({
      text: uiCopy(label), detail: tasks ? String(filterCounts[value]) : undefined,
      selected: value === filter, onPress: () => changeFilter(value),
    })),
    { text: uiCopy("Đóng"), style: "cancel" as const },
  ], { presentation: "sheet" });

  const dueText = (task: Task, section: TaskListSection) => {
    if (!task.dueAt) return "";
    if (section === "today" || section === "tomorrow") return formatViTime(task.dueAt);
    const date = formatViDate(task.dueAt);
    // Keep the year when it is not this year, so "05/01" is never ambiguous.
    return date.slice(6) === formatViDate(now).slice(6) ? date.slice(0, 5) : date;
  };

  const renderTaskRow = ({ task, source }: TaskRow, section: TaskListSection) => {
    const overdue = effectiveTaskStatus(task, now) === "overdue";
    const project = source ? [source.groupName, source.name].filter(Boolean).join(" › ")
      + (source.archived ? uiCopy(" · Đã lưu trữ") : "") : "";
    const statusText = uiCopy(taskStatusLabels[task.status]);
    const due = dueText(task, section);
    const statusDetails = [
      task.status === "review" || task.status === "changes" ? statusText : "",
      overdue ? uiCopy("Quá hạn") : "",
    ].filter(Boolean);
    const label = [task.title, project, statusText, overdue ? uiCopy("Quá hạn") : "",
      task.dueAt ? uiCopy("Hạn · {0}", formatViDateTime(task.dueAt)) : uiCopy("Chưa đặt hạn")].filter(Boolean).join(". ");
    return (
      <Pressable key={task._id} accessibilityRole="button" accessibilityLabel={label}
        accessibilityHint={uiCopy("Mở công việc")} onPress={() => onOpenTask(task)}
        style={({ pressed }) => [local.row, pressed && local.rowPressed]}>
        <TaskStatusGlyph status={task.status} />
        <View style={local.rowCopy}>
          <Text style={[local.rowTitle, task.status === "done" && local.doneTitle]}>{task.title}</Text>
          {!!project && <Text numberOfLines={2} style={local.rowMeta}>{project}</Text>}
          {!!statusDetails.length && (
            <Text style={[local.rowMeta, overdue ? local.danger : local.attention]}>{statusDetails.join(" · ")}</Text>
          )}
        </View>
        {!!due && <Text style={[local.due, overdue && local.danger]}>{due}</Text>}
      </Pressable>
    );
  };

  return (
    <>
      <View style={local.titleRow}>
        <Text accessibilityRole="header" style={local.title}>{t("Việc của tôi", "My tasks")}</Text>
        <IconButton icon={searchOpen ? "x" : "search"} label={searchOpen ? uiCopy("Đóng tìm kiếm") : uiCopy("Tìm công việc hoặc dự án")}
          onPress={() => {
            if (searchOpen) changeQuery("");
            else requestAnimationFrame(() => searchInput.current?.focus());
            setSearchOpen(!searchOpen);
          }} />
        <View>
          <IconButton icon="filter" label={`${uiCopy("Lọc công việc")}: ${filterLabel}`} onPress={openFilter} />
          {filter !== "all" && <View pointerEvents="none" style={local.filterDot} />}
        </View>
      </View>
      {searchOpen && (
        <View style={styles.projectSearchBox}>
          <Icon name="search" size={18} color={colors.textSoft} />
          <DraftInput
            ref={searchInput}
            accessibilityLabel={uiCopy("Tìm theo công việc hoặc dự án")}
            placeholder={uiCopy("Tìm công việc hoặc dự án")}
            placeholderTextColor={colors.textSoft}
            initialValue={query}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onChangeText={changeQuery}
            style={styles.projectSearchInput}
          />
        </View>
      )}
      {filter !== "all" && (
        <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Xóa bộ lọc")} onPress={() => changeFilter("all")} style={local.chip}>
          <Text style={local.chipText}>{uiCopy("Đang lọc: {0}", filterLabel)}</Text>
          <Icon name="x" size={14} color={colors.primaryDark} />
        </Pressable>
      )}
      {!!issue && (
        <EmptyState icon="alert-circle" title={uiCopy("Chưa tải được công việc")}
          description={tasks ? uiCopy("Đang hiển thị dữ liệu đã tải gần nhất.") : uiCopy("Kiểm tra kết nối rồi thử lại.")}
          action={{ label: uiCopy("Thử lại"), onPress: () => void load() }}
        />
      )}
      {loading && !tasks && <ActivityIndicator color={colors.primary} accessibilityLabel={uiCopy("Đang tải công việc")} />}
      {!loading && !issue && !rows.length && (
        <EmptyState
          icon={tasks?.length ? "search" : "check-circle"}
          title={tasks?.length ? uiCopy("Không có công việc phù hợp") : uiCopy("Bạn chưa có công việc được giao")}
          action={tasks?.length ? { label: uiCopy("Xóa bộ lọc"), onPress: () => {
            changeFilter("all");
            searchInput.current?.clear();
            changeQuery("");
          } } : undefined}
        />
      )}
      {!!rows.length && sections.map(({ section, tasks: items }) => {
        const paged = section === "all" || section === "overdue" || section === "done";
        const pagination = paged ? sectionPages[section] : null;
        return (
          <View key={section} style={local.section} onLayout={paged ? (event) => {
            sectionOffsets.current[section] = event.nativeEvent.layout.y;
          } : undefined}>
            {section !== "all" && (
              <View style={local.sectionHeader}>
                <Text accessibilityRole="header" style={[local.sectionTitle, section === "overdue" && local.danger]}>
                  {t(...sectionTitles[section])}
                </Text>
                <Text style={local.sectionCount}>{items.length}</Text>
              </View>
            )}
            {(pagination?.items ?? items).map((item) => renderTaskRow(item, section))}
            {paged && pagination && pagination.pageCount > 1 && (
              <View style={[styles.pagination, local.pagination]}>
                <Button quiet label={t("‹ Trước", "‹ Previous")} disabled={searchPending || pagination.page === 0}
                  onPress={() => goToPage(section, pagination.page - 1)} />
                <Text accessibilityLiveRegion="polite" style={styles.pageLabel}>
                  {uiCopy("Trang {0} / {1}", pagination.page + 1, pagination.pageCount)}
                </Text>
                <Button quiet label={t("Sau ›", "Next ›")}
                  disabled={searchPending || pagination.page === pagination.pageCount - 1}
                  onPress={() => goToPage(section, pagination.page + 1)} />
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}

const local = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 0, marginTop: 4, marginRight: -8 },
  title: { flex: 1, color: colors.text, fontFamily: displayFont, fontSize: 30, lineHeight: 38, fontWeight: "700", letterSpacing: -0.5 },
  filterDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  chip: { alignSelf: "flex-start", minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12,
    borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  chipText: { color: colors.primaryDark, fontSize: 13, fontWeight: "600" },
  section: { marginTop: 8 },
  pagination: { flexWrap: "wrap" },
  sectionHeader: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: "700" },
  sectionCount: { flex: 1, color: colors.textSoft, fontSize: 15, fontVariant: ["tabular-nums"] },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: spacing.gutter, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  rowPressed: { backgroundColor: colors.surfaceMuted },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  doneTitle: { color: colors.textSoft, textDecorationLine: "line-through" },
  rowMeta: { color: colors.textSoft, fontSize: 14, lineHeight: 20 },
  attention: { color: colors.primaryDark, fontWeight: "600" },
  danger: { color: colors.danger },
  due: { alignSelf: "flex-start", paddingTop: 1, color: colors.textSoft, fontSize: 15, lineHeight: 22, fontVariant: ["tabular-nums"] },
});
