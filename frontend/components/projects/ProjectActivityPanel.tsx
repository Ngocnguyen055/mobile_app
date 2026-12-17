import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { activityKinds, type ActivityKind, type ActivityRow } from "../../../shared/projectTracking.ts";
import { formatHours } from "../../domain/workload.ts";
import { taskStatusLabels } from "../../domain/projectPolicy.ts";
import { getActivity } from "../../services/api/tracking.ts";
import { useLanguage, useUiCopy } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import Icon, { type IconName } from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

const actions: Record<ActivityKind, readonly [IconName, string, string]> = {
  task_created: ["plus", "Đã tạo việc", "Created a task"],
  task_status: ["check-circle", "Đã đổi trạng thái", "Changed status"],
  task_assignment: ["user", "Đã đổi phân công", "Changed assignee"],
  task_schedule: ["calendar", "Đã chỉnh lịch", "Updated schedule"],
  task_deleted: ["trash-2", "Đã xóa việc", "Deleted a task"],
  baseline_captured: ["flag", "Đã chốt kế hoạch gốc", "Saved the schedule baseline"],
  permissions_changed: ["user", "Đã cập nhật quyền thành viên", "Updated member permissions"],
  lead_changed: ["user", "Đã đổi người phụ trách", "Changed project lead"],
  capacity_changed: ["clock", "Đã chỉnh giới hạn giờ mỗi tuần", "Changed weekly capacity"],
  time_logged: ["clock", "Đã ghi giờ làm việc", "Logged work"],
  time_removed: ["trash-2", "Đã xóa mục ghi giờ", "Removed a time entry"],
};

export default function ProjectActivityPanel({ projectId }: { projectId: string }) {
  const { language, t } = useLanguage();
  const uiCopy = useUiCopy();
  const { show } = useDialog();
  const [filter, setFilter] = useState<ActivityKind | null>(null);
  const [request, setRequest] = useState<{ before: string | null; kind: ActivityKind | null }>({ before: null, kind: null });
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const locale = language === "vi" ? "vi-VN" : "en-GB";
  const formatters = useMemo(() => ({
    day: new Intl.DateTimeFormat(locale, { dateStyle: "full" }),
    time: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }),
    dateTime: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }),
  }), [locale]);

  const load = (kind: ActivityKind | null, before: string | null = null) => {
    if (before === null) { setRows([]); setNext(null); }
    setFilter(kind);
    setError(false);
    setBusy(true);
    setRequest({ before, kind });
  };

  useEffect(() => {
    const abort = new AbortController();
    void getActivity(projectId, request.before, request.kind, abort.signal).then((page) => {
      if (abort.signal.aborted) return;
      setRows((previous) => request.before ? [...previous, ...page.items] : page.items);
      setNext(page.next);
    }).catch(() => {
      if (!abort.signal.aborted) setError(true);
    }).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => abort.abort();
  }, [projectId, request]);

  const chooseFilter = () => show(t("Lọc hoạt động", "Filter activity"), undefined, [
    { text: t("Tất cả", "All activity"), icon: "list", selected: filter === null, onPress: () => load(null) },
    ...activityKinds.map((kind) => ({ text: t(actions[kind][1], actions[kind][2]), icon: actions[kind][0], selected: filter === kind, onPress: () => load(kind) })),
    { text: t("Đóng", "Close"), style: "cancel" },
  ], { presentation: "sheet", icon: "filter" });

  const detailFor = (row: ActivityRow) => {
    if (row.kind === "time_logged" || row.kind === "time_removed")
      return row.minutes ? t(`${row.minutes} phút`, `${row.minutes} minutes`) : "";
    if (row.kind === "capacity_changed" && row.capacity !== undefined) {
      const hours = (n?: number | null) => n == null ? t("Chưa đặt", "Unset") : formatHours(n);
      return [row.assignee?.name, hours(row.previousCapacity) + " → " + hours(row.capacity)].filter(Boolean).join(" · ");
    }
    if (row.kind === "lead_changed") return row.assignee?.name ?? t("Chưa có người phụ trách", "No lead assigned");
    if (row.kind === "capacity_changed" || row.kind === "permissions_changed") return row.assignee?.name ?? "";
    if (row.kind === "task_status" && row.fromStatus && row.toStatus)
      return `${uiCopy(taskStatusLabels[row.fromStatus])} → ${uiCopy(taskStatusLabels[row.toStatus])}`;
    if (row.kind === "task_assignment") return row.assignee?.name ?? t("Chưa phân công", "Unassigned");
    if (row.kind === "task_schedule") {
      const deadline = (when?: string | null) => when ? formatters.dateTime.format(new Date(when)) : t("Chưa có hạn", "No due date");
      const change = row.fromDue !== row.toDue ? `${deadline(row.fromDue)} → ${deadline(row.toDue)}` : "";
      const moved = row.movedCount ? t(`${row.movedCount} việc liên quan được dời`, `${row.movedCount} related tasks moved`) : "";
      return [change, moved].filter(Boolean).join(" · ");
    }
    return "";
  };

  return <View style={s.panel}>
    <View style={s.heading}>
      <Text accessibilityRole="header" style={s.title}>{t("Nhật ký hoạt động", "Project activity")}</Text>
      <IconButton icon="refresh-cw" label={t("Tải lại hoạt động", "Refresh activity")} onPress={() => load(filter)} />
    </View>
    <View style={s.tools}>
      <Button quiet icon="filter" label={filter ? t(actions[filter][1], actions[filter][2]) : t("Tất cả hoạt động", "All activity")} onPress={chooseFilter} />
    </View>
    {rows.map((row, index) => {
      const date = new Date(row.createdAt);
      const day = formatters.day.format(date);
      const previous = rows[index - 1];
      const detail = detailFor(row);
      return <View key={row._id}>
        {(!previous || day !== formatters.day.format(new Date(previous.createdAt))) &&
          <Text accessibilityRole="header" style={s.day}>{day}</Text>}
        <View style={s.row}>
          <View style={s.glyph}><Icon name={actions[row.kind][0]} color={colors.primaryDark} size={17} /></View>
          <View style={s.copy}>
            <Text style={s.action}>{t(actions[row.kind][1], actions[row.kind][2])}</Text>
            {!!row.title && <Text style={s.task}>{row.title}</Text>}
            {!!detail && <Text style={s.meta}>{detail}</Text>}
            <Text style={s.meta}>{row.actor?.name ?? t("Thành viên", "Member")}</Text>
          </View>
          <Text style={s.meta}>{formatters.time.format(date)}</Text>
        </View>
      </View>;
    })}
    {busy && <ActivityIndicator accessibilityLabel={t("Đang tải hoạt động", "Loading activity")} color={colors.primary} style={s.loading} />}
    {!busy && !!error && <EmptyState icon="alert-circle" title={t("Chưa tải được hoạt động", "Could not load activity")}
      action={{ label: t("Thử lại", "Try again"), onPress: () => load(filter, request.before) }} />}
    {!busy && !error && !rows.length && <EmptyState icon="activity" title={t("Chưa có hoạt động", "No activity yet")}
      description={t("Thay đổi phân công, trạng thái và lịch sẽ xuất hiện ở đây.", "Assignment, status and schedule changes will appear here.")} />}
    {!busy && !error && next && <Button quiet label={t("Xem hoạt động cũ hơn", "Load older activity")} onPress={() => load(filter, next)} />}
  </View>;
}

const s = StyleSheet.create({
  panel: { width: "100%", maxWidth: 760, alignSelf: "center", paddingBottom: 16 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: colors.text, flex: 1, fontSize: 25, fontWeight: "700", letterSpacing: -0.6 },
  tools: { alignItems: "flex-start", marginTop: 4 },
  day: { color: colors.textSoft, fontSize: 13, paddingVertical: 9, paddingHorizontal: 10, marginTop: 14, fontWeight: "600", backgroundColor: colors.surfaceMuted, borderRadius: 6 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingHorizontal: 4, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  glyph: { width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 6, backgroundColor: colors.primarySoft },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  action: { color: colors.text, fontSize: 15, fontWeight: "600" },
  task: { color: colors.text, fontSize: 14 },
  meta: { color: colors.textSoft, fontSize: 13, lineHeight: 19, fontVariant: ["tabular-nums"] },
  loading: { padding: 24 },
});
