import { uiCopy, useUiCopy } from "../../services/language.ts";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScheduleRevisionRow, ScheduleWindow } from "../../../shared/taskSchedule.ts";
import { formatDependencyLag } from "../../domain/taskDependencies.ts";
import { getScheduleHistory } from "../../services/api.ts";
import { styles } from "../../styles/app.ts";
import { colors, displayFont, tones } from "../../styles/theme.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import Button from "../ui/Button.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";
import { errorMessage } from "../../utils/errors.ts";

const dateLabel = (value?: string | null) => value ? formatViDateTime(value) : uiCopy("Chưa có mốc");
const range = (value: ScheduleWindow) => `${dateLabel(value.startsAt)} → ${dateLabel(value.dueAt)}`;
const labels = { root: "Việc gốc", manual: "Sửa tay", automatic: "Dời theo ràng buộc" };

export default function ProjectScheduleHistory({ projectId }: { projectId: string }) {
  const uiCopy = useUiCopy();
  const [rows, setRows] = useState<ScheduleRevisionRow[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState("");
  const [requestId, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    void getScheduleHistory(projectId, null).then((page) => {
      if (!active) return;
      setRows(page.items);
      setNext(page.next);
    }).catch((caught: unknown) => {
      if (active) setError(errorMessage(caught, uiCopy("Chưa tải được lịch sử.")));
    }).finally(() => { if (active) setWaiting(false); });
    return () => { active = false; };
  }, [projectId, requestId]);

  const loadMore = async () => {
    if (!next || waiting) return;
    setWaiting(true);
    setError("");
    try {
      const page = await getScheduleHistory(projectId, next);
      setRows((current) => [...current, ...page.items]);
      setNext(page.next);
    } catch (caught) {
      setError(errorMessage(caught, uiCopy("Chưa tải được lịch sử.")));
    } finally {
      setWaiting(false);
    }
  };

  return <>
    <View style={s.header}>
      <Icon name="clock" color={tones.plum.ink} size={24} />
      <View style={styles.contactText}>
        <Text accessibilityRole="header" style={s.heading}>{uiCopy("Lịch sử đổi lịch")}</Text>
        <Text style={styles.muted}>{uiCopy("Các thay đổi đã áp dụng từ màn xem tác động.")}</Text>
      </View>
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {!rows.length && (waiting ? <Text style={styles.muted}>{uiCopy("Đang tải lịch sử…")}</Text> : error ?
      <Button label={uiCopy("Thử lại")} onPress={() => { setWaiting(true); setError(""); refresh((id) => id + 1); }} secondary /> :
      <EmptyState icon="clock" title={uiCopy("Chưa có lần đổi lịch nào")} description={uiCopy("Sau khi áp dụng bản xem tác động, lần thay đổi sẽ xuất hiện ở đây.")} />)}
    {rows.map((row) => <View key={row._id} style={s.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === row._id }} style={s.row}
        onPress={() => setExpanded(expanded === row._id ? null : row._id)}>
        <View style={styles.contactText}>
          <Text style={styles.strong}>{row.taskTitle}</Text>
          <Text style={styles.muted}>{row.actor?.name ?? uiCopy("Thành viên")} · {dateLabel(row.createdAt)}</Text>
          {row.finishBefore !== row.finishAfter && <Text style={s.milestone}>{uiCopy("Mốc kết thúc ·") + " "}{dateLabel(row.finishBefore)} → {dateLabel(row.finishAfter)}</Text>}
        </View>
        <Icon name={expanded === row._id ? "chevron-up" : "chevron-down"} size={18} />
      </Pressable>
      {expanded === row._id && <>
        {row.changes.map((change) => <View key={change.taskId} style={s.detail}>
          <Text style={styles.strong}>{change.title} · {uiCopy(labels[change.mode])}</Text>
          <Text style={styles.muted}>{uiCopy("Trước ·") + " "}{range(change.before)}</Text>
          <Text style={styles.muted}>Sau · {range(change.after)}</Text>
        </View>)}
        {([ [uiCopy("Gỡ"), row.linksRemoved], [uiCopy("Thêm"), row.linksAdded] ] as const).flatMap(([action, links]) => links.map((link) => (
          <Text key={`${action}-${link.predecessorId}-${link.type}-${link.lagMinutes}`} style={styles.muted}>
            {action} {link.type} {uiCopy("với")} {link.title}{link.lagMinutes ? ` · ${formatDependencyLag(link.lagMinutes)}` : ""}
          </Text>
        )))}
        {!!row.conflictCount && <Text style={s.milestone}>{row.conflictCount} {uiCopy("khoảng trùng giờ đã được chấp nhận")}</Text>}
      </>}
    </View>)}
    {!!next && <Button label={waiting ? uiCopy("Đang tải…") : uiCopy("Xem các lần trước")} disabled={waiting} secondary onPress={() => void loadMore()} />}
  </>;
}

const s = StyleSheet.create({
  header: { flexDirection: "row", gap: 10, alignItems: "center", padding: 12 },
  heading: { color: colors.text, fontFamily: displayFont, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  card: { padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  detail: { borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 6, gap: 3 },
  milestone: { color: tones.plum.ink, fontSize: 12, fontWeight: "700", marginTop: 3 },
});
