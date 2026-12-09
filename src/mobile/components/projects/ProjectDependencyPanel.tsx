import { useUiCopy } from "../../services/language.ts";
import { useEffect, useReducer, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { taskProgressBlocks } from "../../../shared/taskDependencyProgress.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { styles } from "../../styles/app.ts";
import { colors, displayFont, tones } from "../../styles/theme.ts";
import type { Task } from "../../types/api.ts";
import TaskStatusBadge from "../tasks/TaskStatusBadge.tsx";
import Icon from "../ui/Icon.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import ProjectScheduleTimeline from "./ProjectScheduleTimeline.tsx";
import ProjectScheduleHistory from "./ProjectScheduleHistory.tsx";

export default function ProjectDependencyPanel({ projectId, canCaptureBaseline, tasks, onOpenTask }: {
  projectId: string;
  canCaptureBaseline: boolean;
  tasks: ReadonlyMap<string, Task>;
  onOpenTask: (task: Task) => void;
}) {
  const uiCopy = useUiCopy();
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [view, setView] = useState<"links" | "timeline" | "history">("links");
  const [tick, refreshClock] = useReducer((count: number) => count + 1, 0);
  const now = Date.now();
  const rows = [...tasks.values()].flatMap((task) => {
    const blocks = new Map(taskProgressBlocks(task.status, "done", task.dependencies, tasks, now).map((row) => [row.predecessorId, row]));
    return (task.dependencies ?? []).map((link) => ({ task, link, predecessor: tasks.get(link.predecessorId), block: blocks.get(link.predecessorId) }));
  });
  const waiting = rows.filter(({ block }) => block);
  const visible = waitingOnly ? waiting : rows;
  const nextReady = waiting.reduce((first, { block }) => Math.min(first, block?.readyAt ?? Infinity), Infinity);
  useEffect(() => {
    if (view !== "links" || !Number.isFinite(nextReady)) return;
    const timer = setTimeout(refreshClock, Math.min(Math.max(16, nextReady - Date.now() + 1), 2_147_483_647));
    return () => clearTimeout(timer);
  }, [nextReady, tick, view]);
  return <>
    <View style={styles.wrap}>
      {([["links", uiCopy("Các ràng buộc")], ["timeline", uiCopy("Dòng thời gian")], ["history", uiCopy("Lịch sử")]] as const).map(([mode, label]) => <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: view === mode }}
        onPress={() => setView(mode)} style={[styles.scopeChip, view === mode && styles.activeScopeChip]}>
        <Text style={[styles.scopeChipText, view === mode && styles.activeScopeChipText]}>{label}</Text>
      </Pressable>)}
    </View>
    {view === "timeline" && <ProjectScheduleTimeline projectId={projectId} canCaptureBaseline={canCaptureBaseline} tasks={tasks} onOpenTask={onOpenTask} />}
    {view === "history" && <ProjectScheduleHistory key={projectId} projectId={projectId} />}
    {view === "links" && <>
    <View style={s.summary}>
      <View style={s.summaryIcon}><Icon name="git-merge" color={tones.plum.ink} size={24} /></View>
      <View style={styles.contactText}>
        <Text accessibilityRole="header" style={s.heading}>{uiCopy("Luồng công việc")}</Text>
        <Text style={styles.muted}>{rows.length} {uiCopy("liên kết ·")} {waiting.length} {uiCopy("đang chờ")}</Text>
      </View>
    </View>
    {!!rows.length && <View style={styles.wrap}>
      {([false, true] as const).map((only) => <Pressable key={String(only)} accessibilityRole="tab" accessibilityState={{ selected: only === waitingOnly }}
        style={[styles.scopeChip, only === waitingOnly && styles.activeScopeChip]} onPress={() => setWaitingOnly(only)}>
        <Text style={[styles.scopeChipText, only === waitingOnly && styles.activeScopeChipText]}>{only ? uiCopy("Chỉ mục đang chờ") : uiCopy("Tất cả liên kết")}</Text>
      </Pressable>)}
    </View>}
    {!visible.length && <EmptyState icon="git-merge" title={waitingOnly ? uiCopy("Không có mốc đang chờ") : uiCopy("Chưa có ràng buộc")}
      description={waitingOnly ? undefined : uiCopy("Thêm ràng buộc trong màn tạo hoặc sửa công việc.")} />}
    {visible.map(({ task, link, predecessor, block }) => <View key={task._id + link.predecessorId} style={[s.flow, block && s.waiting]}>
      <Pressable disabled={!predecessor} accessibilityRole="button" style={s.node} onPress={() => predecessor && onOpenTask(predecessor)}>
        <Icon name="flag" size={17} color={tones.plum.ink} />
        <View style={styles.contactText}><Text style={styles.muted}>{uiCopy("Việc làm mốc")}</Text><Text style={styles.strong}>{predecessor?.title || uiCopy("Chưa tải được công việc")}</Text></View>
        {predecessor && <TaskStatusBadge status={predecessor.status} />}
      </Pressable>
      <View style={s.connector}><Icon name="arrow-down" size={17} color={tones.plum.ink} /><Text style={styles.muted}>{link.type}{link.lagMinutes ? ` · ${formatDependencyLag(link.lagMinutes)}` : ""}</Text></View>
      <Pressable accessibilityRole="button" style={s.node} onPress={() => onOpenTask(task)}>
        <Icon name="check-square" size={17} color={colors.primaryDark} />
        <View style={styles.contactText}><Text style={styles.muted}>{uiCopy("Việc phụ thuộc")}</Text><Text style={styles.strong}>{task.title}</Text></View>
        <Icon name="chevron-right" size={17} />
      </Pressable>
      <Text style={[styles.muted, block && s.waitingText]}>{block?.message || dependencyCondition(link.type, predecessor?.title || uiCopy("công việc làm mốc"))}</Text>
    </View>)}
    </>}
  </>;
}

const s = StyleSheet.create({
  summary: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 10 },
  summaryIcon: { backgroundColor: tones.plum.paper, padding: 11, borderRadius: 10, borderTopRightRadius: 3 },
  heading: { color: colors.text, fontFamily: displayFont, fontSize: 23, fontWeight: "700" },
  flow: { padding: 11, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, borderLeftColor: tones.plum.ink, borderRadius: 10, backgroundColor: colors.surface },
  waiting: { borderLeftColor: tones.ochre.ink },
  waitingText: { color: tones.ochre.ink, fontWeight: "700" },
  node: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8 },
  connector: { paddingLeft: 4, flexDirection: "row", alignItems: "center", gap: 7 },
});
