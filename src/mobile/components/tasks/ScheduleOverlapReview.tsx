import { useUiCopy } from "../../services/language.ts";
import { Pressable, StyleSheet, Text, View, type DimensionValue } from "react-native";
import type { ScheduleConflict } from "../../../shared/taskSchedule.ts";
import { colors, tones } from "../../styles/theme.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";

const asPercent = (value: number): DimensionValue => `${Math.max(0, Math.min(100, value))}%`;

function OverlapBars({ conflict }: { conflict: ScheduleConflict }) {
  const { planned, otherPlanned, startsAt, dueAt } = conflict;
  const first = Math.min(Date.parse(planned.startsAt), Date.parse(otherPlanned.startsAt));
  const last = Math.max(Date.parse(planned.dueAt), Date.parse(otherPlanned.dueAt));
  const span = last - first;
  const moveBar = (start: string, end: string) => ({
    left: asPercent((Date.parse(start) - first) * 100 / span),
    width: asPercent((Date.parse(end) - Date.parse(start)) * 100 / span),
  });
  const shared = moveBar(startsAt, dueAt);
  return <>
    <Text style={s.task}>{conflict.title}</Text>
    <View style={s.track}>
      <View style={[s.bar, s.firstBar, moveBar(planned.startsAt, planned.dueAt)]} />
      <View style={[s.bar, s.overlap, shared]} />
    </View>
    <Text style={s.task}>{conflict.otherTitle}{conflict.otherProject ? ` · ${conflict.otherProject}` : ""}</Text>
    <View style={s.track}>
      <View style={[s.bar, s.otherBar, moveBar(otherPlanned.startsAt, otherPlanned.dueAt)]} />
      <View style={[s.bar, s.overlap, shared]} />
    </View>
    <View style={s.sharedLabel}>
      <View style={s.dot} />
      <Text style={s.sharedText}>{formatViDateTime(startsAt)} → {formatViDateTime(dueAt)}</Text>
    </View>
  </>;
}

export default function ScheduleOverlapReview({ conflicts, members, onSelect }: {
  conflicts: ScheduleConflict[];
  members: ReadonlyMap<string, string>;
  onSelect: (taskId: string) => void;
}) {
  const uiCopy = useUiCopy();
  return <>
    <View style={s.note}>
      <Icon name="clock" color={tones.ochre.ink} size={20} />
      <Text style={s.noteText}>{uiCopy("Phần màu vàng là thời gian giao nhau. Bạn có thể giữ lịch nếu hai việc làm xen kẽ được hoặc khung lịch chỉ dùng để theo dõi tiến độ.")}</Text>
    </View>
    {conflicts.map((row) => <View key={`${row.taskId}:${row.otherTaskId}`} style={s.card}>
      <Text style={s.name}>{members.get(row.assigneeId) ?? uiCopy("Thành viên dự án")}</Text>
      <OverlapBars conflict={row} />
      <Pressable accessibilityRole="button" onPress={() => onSelect(row.taskId)} style={s.inspect}>
        <Text style={s.inspectText}>{uiCopy("Xem lịch đề xuất")}</Text>
        <Icon name="chevron-right" color={colors.primaryDark} size={17} />
      </Pressable>
    </View>)}
  </>;
}

const s = StyleSheet.create({
  note: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: tones.ochre.paper, borderRadius: 10, padding: 11 },
  noteText: { flex: 1, color: tones.ochre.ink, fontSize: 13, lineHeight: 19 },
  card: { borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 6, padding: 12 },
  name: { color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 3 },
  task: { color: colors.textSoft, fontSize: 12 },
  track: { height: 12, borderRadius: 5, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  bar: { height: 12, position: "absolute", borderRadius: 3, minWidth: 2 },
  firstBar: { backgroundColor: colors.accent },
  otherBar: { backgroundColor: tones.plum.ink },
  overlap: { backgroundColor: "#F59E0B" },
  sharedLabel: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  dot: { backgroundColor: "#F59E0B", width: 9, height: 9, borderRadius: 5 },
  sharedText: { flex: 1, color: tones.ochre.ink, fontSize: 12, fontWeight: "700" },
  inspect: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  inspectText: { fontWeight: "700", color: colors.primaryDark },
});
