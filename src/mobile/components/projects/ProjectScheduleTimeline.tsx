import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type DimensionValue } from "react-native";
import { analyzeProjectSchedule } from "../../../shared/taskSchedule.ts";
import { formatScheduleDuration } from "../../domain/taskSchedule.ts";
import { styles } from "../../styles/app.ts";
import { colors, displayFont, tones } from "../../styles/theme.ts";
import type { Task } from "../../types/api.ts";
import { formatViDate, formatViDateTime } from "../../utils/calendar.ts";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";

const percent = (value: number): DimensionValue => `${Math.max(0, Math.min(100, value))}%`;

export default function ProjectScheduleTimeline({ tasks, onOpenTask }: {
  tasks: ReadonlyMap<string, Task>;
  onOpenTask: (task: Task) => void;
}) {
  const [criticalOnly, setCriticalOnly] = useState(false);
  const { rows, finish, undated } = useMemo(() => analyzeProjectSchedule([...tasks.values()]), [tasks]);
  if (!rows.length) return <EmptyState icon="calendar" title="Chưa có lịch công việc" description="Đặt thời gian bắt đầu và kết thúc để xem tiến độ trên trục thời gian." />;

  const initial = rows[0].start;
  const span = finish - initial;
  const critical = rows.filter(({ slack, task }) => slack === 0 && task.status !== "done");
  const visible = criticalOnly ? critical : rows;
  return <>
    <View style={s.header}>
      <Text style={s.heading} accessibilityRole="header">Dòng thời gian</Text>
      <Text style={styles.muted}>Mốc kết thúc theo lịch · {formatViDateTime(finish)}</Text>
      <View style={s.legend}>
        <View style={s.marker} />
        <Text style={[styles.muted, styles.contactText]}>Đỏ là việc găng. Dời việc này có thể đẩy mốc kết thúc.</Text>
      </View>
      {!!undated && <Text style={styles.muted}>{undated} việc chưa có đủ ngày giờ để vẽ.</Text>}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: criticalOnly }} onPress={() => setCriticalOnly(!criticalOnly)}
        style={[styles.scopeChip, s.filter, criticalOnly && styles.activeScopeChip]}>
        <Text style={[styles.scopeChipText, criticalOnly && styles.activeScopeChipText]}>Chỉ việc găng chưa xong ({critical.length})</Text>
      </Pressable>
    </View>
    {!visible.length && <EmptyState icon="flag" title="Chưa có việc găng cần làm" />}
    {!!visible.length && <View style={s.axis}>
      <Text style={styles.muted}>{formatViDate(initial)}</Text>
      <Text style={styles.muted}>{formatViDate(finish)}</Text>
    </View>}
    {visible.map(({ task, start, end, slack }) => {
      const original = tasks.get(task._id)!;
      const complete = task.status === "done";
      const criticalTask = slack === 0 && !complete;
      const note = complete ? "Hoàn thành" : slack === null ? "Chưa tính được dự phòng" :
        slack < 0 ? "Lịch đang mâu thuẫn" : criticalTask ? "Việc găng" : `Dự phòng ${formatScheduleDuration(slack)}`;
      return <Pressable accessibilityRole="button" key={task._id} onPress={() => onOpenTask(original)}
        style={({ pressed }) => [s.row, pressed && styles.cardPressed]}>
        <View style={s.titleRow}>
          <Text style={[styles.strong, styles.contactText]}>{task.title}</Text>
          <Icon name="chevron-right" size={17} />
        </View>
        <View style={s.track}>
          {[25, 50, 75].map((position) => <View key={position} style={[s.tick, { left: percent(position) }]} />)}
          <View style={[s.span, complete && s.completed, criticalTask && s.critical,
            { left: percent(Math.min(99, (start - initial) / span * 100)), width: percent((end - start) / span * 100) }]} />
        </View>
        <Text style={styles.muted}>{formatViDateTime(start)} → {formatViDateTime(end)}</Text>
        <Text style={[s.note, criticalTask && s.criticalText]}>{note}</Text>
      </Pressable>;
    })}
  </>;
}

const s = StyleSheet.create({
  header: { backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: colors.border, padding: 13, gap: 8 },
  heading: { color: colors.text, fontFamily: displayFont, fontSize: 23, fontWeight: "700" },
  legend: { flexDirection: "row", alignItems: "center", gap: 7 },
  filter: { alignSelf: "flex-start", marginTop: 3 },
  marker: { backgroundColor: colors.danger, width: 9, height: 9, borderRadius: 5 },
  axis: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 9 },
  row: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 11, gap: 5 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  track: { height: 15, marginVertical: 2, backgroundColor: colors.surfaceMuted, borderRadius: 4, overflow: "hidden" },
  tick: { height: "100%", width: 1, backgroundColor: colors.borderStrong, position: "absolute" },
  span: { position: "absolute", height: "100%", minWidth: 3, borderRadius: 3, backgroundColor: tones.plum.ink },
  completed: { backgroundColor: colors.borderStrong },
  critical: { backgroundColor: colors.danger },
  note: { fontSize: 12, color: colors.textSoft, fontWeight: "600" },
  criticalText: { color: colors.dangerDark },
});
