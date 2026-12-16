import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { maxWorkLogMinutes, type WorkLogPage, type WorkLogRow } from "../../../shared/projectTracking.ts";
import { formatHours } from "../../domain/workload.ts";
import { getWorkLogs, postWorkLog, removeWorkLog } from "../../services/api/tracking.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { errorMessage } from "../../utils/errors.ts";
import Button from "../ui/Button.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import TextField from "../ui/TextField.tsx";

const emptyPage: WorkLogPage = { items: [], next: null, totalMinutes: 0 };

export default function TaskWorkLog({ projectId, taskId, userId, estimate, canAdd, readOnly }: {
  projectId: string; taskId: string; userId: string; estimate?: number | null; canAdd: boolean; readOnly: boolean;
}) {
  const { t } = useLanguage();
  const { show } = useDialog();
  const [request, setRequest] = useState<{ before: string | null } | null>(null);
  const [page, setPage] = useState<WorkLogPage>(emptyPage);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{ minutes: string; note: string; id?: string } | null>(null);

  const load = (before: string | null = null) => {
    setLoading(true);
    setLoadFailed(false);
    setRequest({ before });
  };

  useEffect(() => {
    if (!request) return;
    const abort = new AbortController();
    void getWorkLogs(projectId, taskId, request.before, abort.signal).then((result) => {
      if (abort.signal.aborted) return;
      setPage((previous) => request.before ? { ...result, items: [...previous.items, ...result.items] } : result);
    }).catch(() => { if (!abort.signal.aborted) setLoadFailed(true); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [projectId, taskId, request]);

  const add = async () => {
    if (!draft || saving) return;
    const minutes = Number(draft.minutes.trim());
    if (!/^\d+$/.test(draft.minutes.trim()) || minutes < 1 || minutes > maxWorkLogMinutes) {
      setError(t("Nhập số phút từ 1 đến 1440.", "Enter a whole number from 1 to 1440 minutes."));
      return;
    }
    const requestId = draft.id ?? randomUUID();
    setDraft({ ...draft, id: requestId });
    setError("");
    setSaving(true);
    try {
      await postWorkLog(projectId, taskId, requestId, minutes, draft.note.trim());
      Keyboard.dismiss();
      setDraft(null);
      load();
    } catch (cause) {
      setError(errorMessage(cause, t("Chưa ghi được thời gian.", "Could not save time.")));
    } finally { setSaving(false); }
  };

  const requestRemoval = (row: WorkLogRow) => show(t("Xóa mục ghi giờ?", "Remove this time entry?"),
    t("Tổng thời gian thực tế sẽ được tính lại.", "The actual time total will be updated."), [
      { text: t("Hủy", "Cancel"), style: "cancel" },
      { text: t("Xóa", "Remove"), style: "destructive", onPress: async () => {
        setError("");
        setSaving(true);
        try { await removeWorkLog(projectId, taskId, row._id); load(); }
        catch (cause) { setError(errorMessage(cause, t("Chưa xóa được mục ghi giờ.", "Could not remove the entry."))); }
        finally { setSaving(false); }
      } },
    ]);

  const over = estimate == null ? 0 : Math.max(0, page.totalMinutes - estimate);
  const expanded = request !== null;
  return <View style={s.section}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => {
      if (expanded) {
        setRequest(null); setDraft(null); setError("");
      } else load();
    }} disabled={saving} style={({ pressed }) => [s.heading, pressed && s.pressed]}>
      <Icon name="clock" size={17} color={colors.primaryDark} />
      <Text style={s.title}>{t("Thời gian thực tế", "Actual time")}</Text>
      <Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} />
    </Pressable>
    {expanded && <View style={s.body}>
      {(!loadFailed || page.items.length > 0) && <View style={s.summary}>
        <View style={s.metric}><Text style={s.metricLabel}>{t("Đã ghi", "Logged")}</Text>
          <Text style={s.value}>{loading && !page.items.length ? "…" : formatHours(page.totalMinutes)}</Text></View>
        <View style={[s.metric, s.comparison]}><Text style={s.metricLabel}>{t("Ước tính", "Estimate")}</Text>
          <Text style={s.value}>{estimate == null ? "—" : formatHours(estimate)}</Text></View>
      </View>}
      {!!over && <Text style={s.warning}>{t("Vượt ước tính", "Over estimate")} · {formatHours(over)}</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={s.warning}>{error}</Text>}
      {draft ? <View style={s.form}>
        <Text style={s.metricLabel}>{t("Số phút làm việc", "Minutes worked")}</Text>
        <TextField label={t("Số phút làm việc", "Minutes worked")} placeholder="90" value={draft.minutes} inputMode="numeric" maxLength={4} editable={!saving}
          onChangeText={(minutes) => setDraft({ ...draft, minutes, id: undefined })} />
        <Text style={s.metricLabel}>{t("Ghi chú (tùy chọn)", "Note (optional)")}</Text>
        <TextField label={t("Ghi chú giờ làm", "Time entry note")} placeholder={t("Đã làm gì?", "What did you work on?")} value={draft.note} maxLength={300} editable={!saving}
          onChangeText={(note) => setDraft({ ...draft, note, id: undefined })} />
        <View style={s.actions}>
          <Button quiet disabled={saving} label={t("Hủy", "Cancel")} onPress={() => { setDraft(null); setError(""); }} />
          <Button disabled={saving} label={saving ? t("Đang lưu…", "Saving…") : t("Lưu giờ làm", "Save time")} onPress={() => void add()} />
        </View>
      </View> : canAdd && <Button quiet icon="plus" disabled={saving} label={t("Ghi giờ làm", "Log time")}
        onPress={() => setDraft({ minutes: "", note: "" })} />}
      {page.items.map((row) => <View key={row._id} style={s.entry}>
        <View style={s.entryCopy}>
          <Text style={s.entryTitle}>{row.actor?.name ?? t("Thành viên", "Member")} · {formatHours(row.minutes)}</Text>
          <Text style={s.metricLabel}>{formatViDateTime(row.createdAt)}</Text>
          {!!row.note && <Text style={s.note}>{row.note}</Text>}
        </View>
        {!readOnly && row.actor?._id === userId && <IconButton icon="trash-2" label={t("Xóa mục ghi giờ", "Remove time entry")}
          disabled={saving} onPress={() => requestRemoval(row)} />}
      </View>)}
      {loading && <ActivityIndicator color={colors.primary} accessibilityLabel={t("Đang tải giờ làm", "Loading time entries")} />}
      {loadFailed && <Button quiet label={t("Tải lại giờ làm", "Retry loading time entries")} onPress={() => load(request.before)} />}
      {!loading && !loadFailed && !page.items.length && <Text style={s.metricLabel}>{t("Chưa ghi giờ cho việc này.", "No time logged yet.")}</Text>}
      {!loading && !loadFailed && page.next && <Button quiet label={t("Xem thêm mục ghi giờ", "Load more entries")} onPress={() => load(page.next)} />}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  heading: { flexDirection: "row", minHeight: 46, alignItems: "center", gap: 8, paddingHorizontal: 4 },
  pressed: { backgroundColor: colors.surfaceMuted },
  title: { flex: 1, color: colors.text, fontWeight: "600", fontSize: 14 },
  body: { gap: 8, paddingBottom: 10 },
  summary: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 6, paddingVertical: 10 },
  metric: { flex: 1, paddingHorizontal: 12, gap: 2 },
  comparison: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  metricLabel: { color: colors.textSoft, fontSize: 13 },
  value: { color: colors.text, fontSize: 18, fontWeight: "600", fontVariant: ["tabular-nums"] },
  warning: { color: colors.dangerDark, fontSize: 13 },
  entry: { flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: 7 },
  entryCopy: { flex: 1, gap: 2 },
  entryTitle: { fontSize: 14, color: colors.text, fontWeight: "600" },
  note: { fontSize: 14, color: colors.text },
  form: { gap: 5 },
  actions: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 6 },
});
