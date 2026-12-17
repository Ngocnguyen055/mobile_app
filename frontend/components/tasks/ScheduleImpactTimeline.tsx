import { Pressable, StyleSheet, Text, View, useWindowDimensions, type DimensionValue } from "react-native";

import type { SchedulePreview, ScheduleWindow } from "../../../shared/taskSchedule.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import { formatViDate, formatViDateTime, formatViTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";

const percent = (value: number): DimensionValue => `${value}%`;
const minute = 60_000;

const bounds = ({ startsAt, dueAt }: ScheduleWindow) => ({
  start: Date.parse(startsAt ?? ""),
  end: Date.parse(dueAt ?? ""),
});

export default function ScheduleImpactTimeline({ preview, onSelect, disabled }: {
  preview: SchedulePreview;
  onSelect: (taskId: string) => void;
  disabled: boolean;
}) {
  const { t } = useLanguage();
  const { fontScale, width } = useWindowDimensions();
  const rows = [{ taskId: preview.taskId, title: preview.title, before: preview.before, after: preview.after }, ...preview.moves];
  const times = rows.flatMap(({ before, after }) => {
    const old = bounds(before);
    const proposed = bounds(after);
    return [old.start, old.end, proposed.start, proposed.end].filter(Number.isFinite);
  });
  const first = Math.min(...times);
  const last = Math.max(...times);
  const tickSize = (last - first >= 60 * minute ? 60 : 15) * minute;
  const start = Math.floor(first / tickSize) * tickSize;
  const finish = Math.ceil(last / tickSize) * tickSize;
  const span = finish - start;
  const chart = Number.isFinite(span) && span > 0;
  const tickCount = fontScale <= 1.15 && width >= 360 && span / tickSize === 4 ? 4 : 2;
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => start + span * index / tickCount);
  const hours = chart && span < 24 * 60 * minute;
  const oldLabel = t("Lịch cũ", "Previous schedule");
  const newLabel = t("Đề xuất", "Proposed schedule");

  const bar = (window: ScheduleWindow, proposed: boolean) => {
    const range = bounds(window);
    if (!chart || !(range.start <= range.end)) return null;
    return <View style={[s.bar, proposed ? [s.proposed, s.proposedBar] : s.previous,
      { left: percent((range.start - start) / span * 100), width: percent((range.end - range.start) / span * 100) }]} />;
  };
  const rangeText = (window: ScheduleWindow) => [window.startsAt, window.dueAt]
    .map((value) => value ? formatViDateTime(value) : t("Chưa có mốc", "Not scheduled")).join(" → ");

  return <View>
    {chart && <View style={s.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={s.labelSpace} />
      <View style={s.ticks}>{ticks.map((tick, index) => <Text key={tick} style={[s.axisText, { left: percent(index / tickCount * 100) }]}>
        {hours ? formatViTime(tick) : formatViDate(tick).slice(0, 5)}
      </Text>)}</View>
      <View style={s.arrow} />
    </View>}
    {rows.map(({ taskId, title, before, after }) => <Pressable key={taskId} accessibilityRole="button" disabled={disabled}
      accessibilityLabel={`${title}. ${oldLabel} ${rangeText(before)}. ${newLabel} ${rangeText(after)}`}
      accessibilityHint={t("Xem chi tiết đổi lịch", "View schedule change")}
      onPress={() => onSelect(taskId)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <Text style={[s.task, chart && s.labelSpace]}>{title}</Text>
      {chart && <View style={s.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ticks.map((tick, index) => <View key={tick} style={[s.gridLine, { left: percent(index / tickCount * 100) }]} />)}
        {bar(before, false)}
        {bar(after, true)}
      </View>}
      <View style={s.arrow}><Icon name="chevron-right" size={16} color={colors.primaryDark} /></View>
    </Pressable>)}
    {chart && <View style={s.legend}>
      <View style={s.legendItem}><View style={[s.swatch, s.previous]} /><Text style={s.legendText}>{oldLabel}</Text></View>
      <View style={s.legendItem}><View style={[s.swatch, s.proposed]} /><Text style={s.legendText}>{newLabel}</Text></View>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  axis: { flexDirection: "row", alignItems: "flex-end", gap: 8, minHeight: 25 },
  labelSpace: { flexBasis: "32%", flexGrow: 0, flexShrink: 0, minWidth: 0 },
  ticks: { flex: 1, minHeight: 26 },
  axisText: { position: "absolute", width: 46, marginLeft: -23, bottom: 2, textAlign: "center", color: colors.textSoft,
    fontSize: 12, lineHeight: 18, fontVariant: ["tabular-nums"] },
  row: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  task: { color: colors.text, fontSize: 14, lineHeight: 19, flex: 1 },
  track: { flex: 1, height: 46, backgroundColor: colors.surfaceMuted, borderRadius: 4 },
  arrow: { width: 22, alignItems: "flex-end" },
  gridLine: { position: "absolute", top: 0, bottom: 0, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  bar: { position: "absolute", height: 9, minWidth: 2, borderRadius: 3, top: 9 },
  previous: { backgroundColor: colors.textSoft },
  proposed: { backgroundColor: colors.primary },
  proposedBar: { top: 27 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 16, paddingTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendText: { color: colors.textSoft, fontSize: 13, lineHeight: 18 },
  swatch: { width: 18, height: 9, borderRadius: 3, top: 0 },
  pressed: { backgroundColor: colors.surfaceMuted },
});
