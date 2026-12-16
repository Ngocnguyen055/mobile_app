import { useLanguage, useUiCopy } from "../../services/language.ts";
import { useMemo, useState } from "react";
import { Keyboard, StyleSheet, Text, View, type DimensionValue } from "react-native";
import { emptyWorkload, maxWeeklyCapacityMinutes, summarizeWorkload, workloadWeekMs, workloadWeekStart } from "../../../shared/projectWorkload.ts";
import { formatHours, formatWorkloadDate, hoursInput, parseHours } from "../../domain/workload.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { Project, Task, User } from "../../types/api.ts";
import Button from "../ui/Button.tsx";
import EmptyState from "../ui/EmptyState.tsx";
import IconButton from "../ui/IconButton.tsx";
import TextField from "../ui/TextField.tsx";
import { Avatar } from "../ui/Header.tsx";
import { errorMessage } from "../../utils/errors.ts";

export default function ProjectWorkloadPanel({ project, tasks, members, onSaveCapacity }: {
  project: Project;
  tasks: Task[];
  members: User[];
  onSaveCapacity: (memberId: string, minutes: number | null) => Promise<void>;
}) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const [week, setWeek] = useState(() => workloadWeekStart(Date.now()));
  const [editing, setEditing] = useState<string | null>(null);
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const totals = useMemo(() => summarizeWorkload(tasks, week), [tasks, week]);
  const canEdit = !project.archived && (project.permissions.manageWorkload ?? project.permissions.manageResources);
  const thisWeek = week === workloadWeekStart(Date.now());
  const rows = members.map((member) => {
    const total = totals.get(member._id) ?? emptyWorkload;
    const capacity = project.workloadCapacity?.[member._id];
    return { member, total, capacity, excess: capacity === undefined ? 0 : Math.max(total.minutes - capacity, 0) };
  }).sort((a, b) => b.excess - a.excess);
  const totalMinutes = rows.reduce((sum, row) => sum + row.total.minutes, 0);
  const overloaded = rows.filter(({ excess }) => excess > 0).length;
  const withoutCapacity = rows.filter(({ capacity }) => capacity === undefined).length;

  const save = async () => {
    if (!editing || saving) return;
    setError("");
    setSaving(true);
    try {
      const minutes = parseHours(hours, maxWeeklyCapacityMinutes, uiCopy("Số giờ mỗi tuần"));
      await onSaveCapacity(editing, minutes);
      Keyboard.dismiss();
      setEditing(null);
    } catch (cause) {
      setError(errorMessage(cause, uiCopy("Chưa lưu được số giờ mỗi tuần.")));
    } finally {
      setSaving(false);
    }
  };

  return <View style={s.panel}>
    <View style={s.header}>
      <Text accessibilityRole="header" style={s.title}>{uiCopy("Tải công việc")}</Text>
      <Text style={styles.muted}>{uiCopy("Ước tính cho việc chưa xong trong dự án. Việc kéo qua nhiều tuần được chia theo số ngày trong lịch.")}</Text>
      <View style={s.week}>
        <IconButton icon="chevron-left" label={uiCopy("Tuần trước")} onPress={() => setWeek((value) => value - workloadWeekMs)} />
        <View style={s.weekCopy}>
          <Text style={styles.strong}>{thisWeek ? uiCopy("Tuần này") : formatWorkloadDate(week)}</Text>
          <Text style={styles.muted}>{formatWorkloadDate(week)} – {formatWorkloadDate(week + workloadWeekMs - 1)}</Text>
        </View>
        <IconButton icon="chevron-right" label={uiCopy("Tuần sau")} onPress={() => setWeek((value) => value + workloadWeekMs)} />
      </View>
      {!!rows.length && <View style={s.summary}>
        <View style={s.summaryMetric}>
          <Text style={s.summaryValue}>{formatHours(totalMinutes)}</Text>
          <Text style={styles.muted}>{t("Việc đã ước tính", "Estimated work")}</Text>
        </View>
        <View style={[s.summaryMetric, s.divider]}>
          <Text style={[s.summaryValue, overloaded > 0 && s.overload]}>{overloaded}</Text>
          <Text style={styles.muted}>{t("Người vượt tải", "Over capacity")}</Text>
        </View>
        <View style={[s.summaryMetric, s.divider]}>
          <Text style={s.summaryValue}>{withoutCapacity}</Text>
          <Text style={styles.muted}>{t("Chưa đặt giờ", "No capacity set")}</Text>
        </View>
      </View>}
    </View>
    {!members.length && <EmptyState icon="users" title={uiCopy("Chưa có thành viên")} />}
    {rows.map(({ member, total, capacity, excess }) => {
      const fraction = capacity ? Math.min(total.minutes / capacity, 1) : Number(total.minutes > 0);
      const bar: DimensionValue = `${fraction * 100}%`;
      const isEditing = canEdit && editing === member._id;
      return <View key={member._id} style={s.member}>
        <View style={s.memberRow}>
          <Avatar name={member.name} />
          <View style={s.memberCopy}>
            <Text style={styles.strong}>{member.name}</Text>
            <Text style={s.hours}>{formatHours(total.minutes)}{capacity === undefined ? uiCopy(" · chưa đặt giới hạn") : ` / ${formatHours(capacity)}`}</Text>
          </View>
          {canEdit && !isEditing && <IconButton icon="edit-2" label={uiCopy("Số giờ mỗi tuần của {0}", member.name)} disabled={saving}
            onPress={() => { setHours(hoursInput(capacity)); setError(""); setEditing(member._id); }} />}
        </View>
        <View style={s.memberDetail}>
          {capacity !== undefined && <View style={s.track}><View style={[s.fill, !!excess && s.alertFill, { width: bar }]} /></View>}
          {!!excess && <Text style={s.overload}>{uiCopy("Vượt") + " "}{formatHours(excess)}</Text>}
          <Text style={styles.muted}>{total.tasks} {uiCopy("việc trong tuần")}{total.unestimated ? uiCopy(" · {0} chưa ước tính", total.unestimated) : ""}{total.unscheduled ? uiCopy(" · {0} việc chưa có lịch", total.unscheduled) : ""}</Text>
        </View>
        {isEditing && <View style={s.editor}>
          <Text style={styles.fieldLabel}>{uiCopy("Số giờ mỗi tuần của") + " "}{member.name}</Text>
          <TextField label={uiCopy("Số giờ mỗi tuần của {0}", member.name)} value={hours} onChangeText={setHours} inputMode="decimal"
            placeholder={uiCopy("Bỏ trống để gỡ giới hạn")} editable={!saving} />
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          <View style={styles.wrap}>
            <Button label={uiCopy("Hủy")} onPress={() => setEditing(null)} secondary disabled={saving} />
            <Button label={saving ? uiCopy("Đang lưu…") : uiCopy("Lưu số giờ")} disabled={saving} onPress={() => void save()} />
          </View>
        </View>}
      </View>;
    })}
  </View>;
}

const s = StyleSheet.create({
  panel: { width: "100%", maxWidth: 760, alignSelf: "center" },
  header: { gap: 8, paddingBottom: 12 },
  title: { color: colors.text, fontSize: 25, fontWeight: "700", letterSpacing: -0.6 },
  week: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingBottom: 6 },
  weekCopy: { flex: 1, alignItems: "center", gap: 2 },
  summary: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 8, paddingVertical: 13 },
  summaryMetric: { flex: 1, paddingHorizontal: 10, gap: 3 },
  summaryValue: { color: colors.text, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  member: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingVertical: 12, gap: 8 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  memberCopy: { flex: 1, minWidth: 0, gap: 2 },
  memberDetail: { paddingLeft: 46, gap: 5 },
  editor: { marginLeft: 46, padding: 10, borderRadius: 8, backgroundColor: colors.surfaceMuted, gap: 6 },
  hours: { color: colors.textSoft, fontSize: 14, fontVariant: ["tabular-nums"] },
  overload: { color: tones.clay.ink, fontWeight: "700" },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.primary, borderRadius: 5 },
  alertFill: { backgroundColor: tones.clay.ink },
});
