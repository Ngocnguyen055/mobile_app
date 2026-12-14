import { uiCopy, useUiCopy } from "../../services/language.ts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type DimensionValue } from "react-native";
import { compareScheduleBaseline, type ScheduleBaseline } from "../../../shared/scheduleBaseline.ts";
import { analyzeProjectSchedule } from "../../../shared/taskSchedule.ts";
import { formatScheduleDuration } from "../../domain/taskSchedule.ts";
import { captureScheduleBaseline, getScheduleBaseline } from "../../services/api/tasks.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { Task } from "../../types/api.ts";
import { formatViDate, formatViDateTime } from "../../utils/calendar.ts";
import EmptyState from "../ui/EmptyState.tsx";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import { errorMessage } from "../../utils/errors.ts";
import { useDialog } from "../ui/DialogProvider.tsx";

const percent = (value: number): DimensionValue => `${Math.max(0, Math.min(100, value))}%`;
const displayWindow = (startsAt?: string | null, dueAt?: string | null) =>
  `${startsAt ? formatViDateTime(startsAt) : uiCopy("Chưa đặt giờ bắt đầu")} → ${dueAt ? formatViDateTime(dueAt) : uiCopy("Chưa đặt hạn")}`;

function finishChange(before: number | null, now: number | null) {
  if (before === null || now === null) return uiCopy("Chưa đủ mốc để so sánh");
  const delta = now - before;
  return delta ? `${delta > 0 ? uiCopy("Muộn hơn") : uiCopy("Sớm hơn")} ${formatScheduleDuration(Math.abs(delta))}` : uiCopy("Giữ mốc kết thúc");
}

export default function ProjectScheduleTimeline({ projectId, canCaptureBaseline, tasks, onOpenTask }: {
  projectId: string;
  canCaptureBaseline: boolean;
  tasks: ReadonlyMap<string, Task>;
  onOpenTask: (task: Task) => void;
}) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [showBaseline, setShowBaseline] = useState(true);
  const [baseline, setBaseline] = useState<ScheduleBaseline | null>(null);
  const [baselineBusy, setBaselineBusy] = useState(true);
  const [baselineError, setBaselineError] = useState("");
  const { rows, finish, undated } = useMemo(() => analyzeProjectSchedule([...tasks.values()]), [tasks]);
  const comparison = useMemo(() => baseline ? compareScheduleBaseline(baseline, tasks) : null, [baseline, tasks]);
  const refreshBaseline = useCallback(async (capture = false) => {
    setBaselineBusy(true);
    setBaselineError("");
    try {
      setBaseline(await (capture ? captureScheduleBaseline(projectId) : getScheduleBaseline(projectId)));
    } catch (cause) {
      setBaselineError(errorMessage(cause, uiCopy("Chưa tải được kế hoạch gốc.")));
    } finally {
      setBaselineBusy(false);
    }
  }, [projectId]);
  useEffect(() => { void refreshBaseline(); }, [refreshBaseline]);
  const confirmCapture = () => showDialog(uiCopy("Chốt kế hoạch gốc?"), uiCopy("DayMate sẽ giữ một bản lịch công việc đã lưu để đối chiếu với những lần thay đổi sau."), [
    { text: uiCopy("Hủy"), style: "cancel" },
    { text: uiCopy("Chốt kế hoạch"), onPress: () => void refreshBaseline(true) },
  ]);

  const overlay = showBaseline && !!comparison;
  const initial = overlay ? baseline!.tasks.reduce((earliest, task) => task.startsAt ? Math.min(earliest, Date.parse(task.startsAt)) : earliest, rows[0]?.start ?? Infinity) : rows[0]?.start ?? Infinity;
  const axisEnd = overlay ? Math.max(finish, comparison.finishBefore ?? -Infinity) : finish;
  const span = axisEnd - initial;
  const barPosition = (start: number, end: number) => ({
    left: percent(Math.min(99, (start - initial) / span * 100)), width: percent((end - start) / span * 100),
  });
  const critical = rows.filter(({ slack, task }) => slack === 0 && task.status !== "done");
  const visible = criticalOnly ? critical : rows;
  const undatedChanges = overlay && !criticalOnly ? [...tasks.values()].filter((task) => !task.startsAt || !task.dueAt) : [];
  return <>
    <View style={s.header}>
      {Number.isFinite(finish) && <>
        <Text style={styles.muted}>{uiCopy("Mốc kết thúc")}</Text>
        <Text style={s.finish}>{formatViDateTime(finish)}</Text>
      </>}
      {!!critical.length && <View style={s.legend}>
        <View style={s.marker} />
        <Text style={[styles.muted, styles.contactText]}>{uiCopy("Việc găng")}</Text>
      </View>}
      {!!undated && <Text style={styles.muted}>{undated} {uiCopy("việc chưa có đủ ngày giờ để vẽ.")}</Text>}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: criticalOnly }} onPress={() => setCriticalOnly(!criticalOnly)}
        style={s.filter}>
        <Icon name={criticalOnly ? "check-square" : "square"} size={19} color={colors.primaryDark} />
        <Text style={s.filterLabel}>{uiCopy("Chỉ việc găng chưa xong (")}{critical.length})</Text>
      </Pressable>
    </View>
    <View style={s.header}>
      <Text accessibilityRole="header" style={styles.strong}>{uiCopy("Kế hoạch gốc")}</Text>
      {baseline && comparison ? <>
        <Text style={styles.muted}>{uiCopy("Đã chốt") + " "}{formatViDateTime(baseline.capturedAt)}</Text>
        <Text style={styles.strong}>{finishChange(comparison.finishBefore, comparison.finishNow)}</Text>
        {comparison.finishBefore !== null && <Text style={styles.muted}>{uiCopy("Mốc kết thúc gốc ·") + " "}{formatViDateTime(comparison.finishBefore)}</Text>}
        <Text style={styles.muted}>{comparison.changed} {uiCopy("đổi lịch ·")} {comparison.added} {uiCopy("mới ·")} {comparison.removed.length} {uiCopy("đã xóa")}</Text>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: showBaseline }} onPress={() => setShowBaseline((value) => !value)}
          style={s.filter}>
          <Icon name={showBaseline ? "check-square" : "square"} size={19} color={colors.primaryDark} />
          <Text style={s.filterLabel}>{uiCopy("So sánh mốc gốc")}</Text>
        </Pressable>
      </> : <>
        <Text accessibilityLiveRegion="polite" style={styles.muted}>{baselineBusy ? uiCopy("Đang tải kế hoạch gốc…") : baselineError ? uiCopy("Chưa kiểm tra được kế hoạch gốc.") : uiCopy("Chưa có kế hoạch gốc.")}</Text>
        <View style={styles.wrap}>
          {canCaptureBaseline && Number.isFinite(finish) && !baselineError && <Pressable accessibilityRole="button" style={s.filter} disabled={baselineBusy} onPress={confirmCapture}>
            <Icon name="flag" color={colors.primaryDark} size={17} /><Text style={s.filterLabel}>{uiCopy("Chốt kế hoạch gốc")}</Text>
          </Pressable>}
          {baselineError ? <Button label={uiCopy("Thử lại")} icon="refresh-cw" secondary disabled={baselineBusy} onPress={() => void refreshBaseline()} />
            : <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Tải lại")} style={s.filter} disabled={baselineBusy} onPress={() => void refreshBaseline()}>
              <Icon name="refresh-cw" size={17} color={colors.textSoft} />
            </Pressable>}
        </View>
      </>}
      {!!baselineError && <Text accessibilityLiveRegion="polite" style={styles.error}>{baselineError}</Text>}
    </View>
    {!visible.length && <EmptyState icon="calendar" title={criticalOnly ? uiCopy("Chưa có việc găng cần làm") : uiCopy("Chưa có đủ lịch công việc")}
      description={criticalOnly ? undefined : uiCopy("Đặt cả giờ bắt đầu và hạn để vẽ dòng thời gian.")} />}
    {!!visible.length && <View style={s.axis}>
      <Text style={styles.muted}>{formatViDate(initial)}</Text>
      <Text style={styles.muted}>{formatViDate(axisEnd)}</Text>
    </View>}
    {visible.map(({ task, start, end, slack }) => {
      const original = tasks.get(task._id)!;
      const complete = task.status === "done";
      const old = overlay ? comparison.byTask.get(task._id) : undefined;
      const oldStart = Date.parse(old?.startsAt ?? "");
      const oldEnd = Date.parse(old?.dueAt ?? "");
      const criticalTask = slack === 0 && !complete;
      const note = complete ? uiCopy("Hoàn thành") : slack === null ? uiCopy("Chưa tính được dự phòng") :
        slack < 0 ? uiCopy("Lịch đang mâu thuẫn") : criticalTask ? uiCopy("Việc găng") : uiCopy("Dự phòng {0}", formatScheduleDuration(slack));
      return <Pressable accessibilityRole="button" key={task._id} onPress={() => onOpenTask(original)}
        style={({ pressed }) => [s.row, pressed && styles.cardPressed]}>
        <View style={s.titleRow}>
          <Text style={[styles.strong, styles.contactText]}>{task.title}</Text>
          <Icon name="chevron-right" size={17} />
        </View>
        {oldStart < oldEnd && <View style={[s.track, s.oldTrack]}><View style={[s.span, s.oldSpan, barPosition(oldStart, oldEnd)]} /></View>}
        <View style={s.track}>
          {[25, 50, 75].map((position) => <View key={position} style={[s.tick, { left: percent(position) }]} />)}
          <View style={[s.span, complete && s.completed, criticalTask && s.critical, barPosition(start, end)]} />
        </View>
        {overlay && <Text style={styles.muted}>{old ? uiCopy("Gốc · {0}", displayWindow(old.startsAt, old.dueAt)) : uiCopy("Thêm sau khi chốt kế hoạch")}</Text>}
        <Text style={styles.muted}>{overlay ? uiCopy("Hiện tại · ") : ""}{formatViDateTime(start)} → {formatViDateTime(end)}</Text>
        <Text style={[s.note, criticalTask && s.criticalText]}>{note}</Text>
      </Pressable>;
    })}
    {undatedChanges.map((task) => {
      const old = comparison?.byTask.get(task._id);
      return <Pressable accessibilityRole="button" key={task._id} style={s.row} onPress={() => onOpenTask(task)}>
        <Text style={styles.strong}>{task.title}</Text>
        <Text style={styles.muted}>{old ? uiCopy("Gốc · {0}", displayWindow(old.startsAt, old.dueAt)) : uiCopy("Thêm sau khi chốt kế hoạch")}</Text>
        <Text style={styles.muted}>{uiCopy("Hiện tại ·") + " "}{displayWindow(task.startsAt, task.dueAt)}</Text>
      </Pressable>;
    })}
    {overlay && !criticalOnly && comparison.removed.map((task) => <View key={task.taskId} style={s.row}>
      <Text style={styles.strong}>{task.title}</Text>
      <Text style={styles.muted}>{uiCopy("Gốc ·") + " "}{displayWindow(task.startsAt, task.dueAt)}</Text>
      <Text style={styles.muted}>{uiCopy("Đã xóa khỏi lịch hiện tại")}</Text>
    </View>)}
  </>;
}

const s = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong, paddingVertical: 8, gap: 6 },
  finish: { color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: "700", fontVariant: ["tabular-nums"] },
  legend: { flexDirection: "row", alignItems: "center", gap: 7 },
  filter: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  filterLabel: { color: colors.primaryDark, fontSize: 14, fontWeight: "600", flexShrink: 1 },
  marker: { backgroundColor: colors.danger, width: 9, height: 9, borderRadius: 5 },
  axis: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 9 },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingVertical: 12, gap: 5 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  track: { height: 10, marginVertical: 4, backgroundColor: colors.surfaceMuted, borderRadius: 3, overflow: "hidden" },
  oldTrack: { height: 7, marginBottom: 0 },
  tick: { height: "100%", width: 1, backgroundColor: colors.borderStrong, position: "absolute" },
  span: { position: "absolute", height: "100%", minWidth: 3, borderRadius: 3, backgroundColor: tones.plum.ink },
  oldSpan: { backgroundColor: colors.borderStrong },
  completed: { backgroundColor: colors.borderStrong },
  critical: { backgroundColor: colors.danger },
  note: { fontSize: 12, color: colors.textSoft, fontWeight: "600" },
  criticalText: { color: colors.dangerDark },
});
