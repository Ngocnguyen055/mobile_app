import { useUiCopy } from "../../services/language.ts";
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
import { errorMessage } from "../../utils/errors.ts";

export default function ProjectWorkloadPanel({ project, tasks, members, onSaveCapacity }: {
  project: Project;
  tasks: Task[];
  members: User[];
  onSaveCapacity: (memberId: string, minutes: number | null) => Promise<void>;
}) {
  const uiCopy = useUiCopy();
  const [week, setWeek] = useState(() => workloadWeekStart(Date.now()));
  const [editing, setEditing] = useState<string | null>(null);
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const totals = useMemo(() => summarizeWorkload(tasks, week), [tasks, week]);
  const canEdit = !project.archived && (project.permissions.manageWorkload ?? project.permissions.manageResources);
  const thisWeek = week === workloadWeekStart(Date.now());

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

  return <>
    <View style={s.card}>
      <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Tải công việc")}</Text>
      <Text style={styles.muted}>{uiCopy("Ước tính cho việc chưa xong trong dự án. Việc kéo qua nhiều tuần được chia theo số ngày trong lịch.")}</Text>
      <View style={s.week}>
        <IconButton icon="chevron-left" label={uiCopy("Tuần trước")} onPress={() => setWeek((value) => value - workloadWeekMs)} />
        <View style={s.weekCopy}>
          <Text style={styles.strong}>{thisWeek ? uiCopy("Tuần này") : formatWorkloadDate(week)}</Text>
          <Text style={styles.muted}>{formatWorkloadDate(week)} – {formatWorkloadDate(week + workloadWeekMs - 1)}</Text>
        </View>
        <IconButton icon="chevron-right" label={uiCopy("Tuần sau")} onPress={() => setWeek((value) => value + workloadWeekMs)} />
      </View>
    </View>
    {!members.length && <EmptyState icon="users" title={uiCopy("Chưa có thành viên")} />}
    {members.map((member) => {
      const total = totals.get(member._id) ?? emptyWorkload;
      const capacity = project.workloadCapacity?.[member._id];
      const excess = capacity === undefined ? 0 : Math.max(total.minutes - capacity, 0);
      const fraction = capacity ? Math.min(total.minutes / capacity, 1) : Number(total.minutes > 0);
      const bar: DimensionValue = `${fraction * 100}%`;
      const isEditing = canEdit && editing === member._id;
      return <View key={member._id} style={s.card}>
        <View style={s.memberRow}>
          <Text style={[styles.strong, styles.contactText]}>{member.name}</Text>
          {!!excess && <Text style={s.overload}>{uiCopy("Vượt") + " "}{formatHours(excess)}</Text>}
        </View>
        <Text style={s.hours}>{formatHours(total.minutes)}{capacity === undefined ? uiCopy(" · chưa đặt giới hạn") : ` / ${formatHours(capacity)}`}</Text>
        {capacity !== undefined && <View style={s.track}><View style={[s.fill, !!excess && s.alertFill, { width: bar }]} /></View>}
        <Text style={styles.muted}>{total.tasks} {uiCopy("việc trong tuần")}{total.unestimated ? uiCopy(" · {0} chưa ước tính", total.unestimated) : ""}{total.unscheduled ? uiCopy(" · {0} việc chưa có lịch", total.unscheduled) : ""}</Text>
        {isEditing ? <>
          <Text style={styles.fieldLabel}>{uiCopy("Số giờ mỗi tuần của") + " "}{member.name}</Text>
          <TextField label={uiCopy("Số giờ mỗi tuần của {0}", member.name)} value={hours} onChangeText={setHours} inputMode="decimal"
            placeholder={uiCopy("Bỏ trống để gỡ giới hạn")} editable={!saving} />
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          <View style={styles.wrap}>
            <Button label={uiCopy("Hủy")} onPress={() => setEditing(null)} secondary disabled={saving} />
            <Button label={saving ? uiCopy("Đang lưu…") : uiCopy("Lưu số giờ")} disabled={saving} onPress={() => void save()} />
          </View>
        </> : canEdit && <View style={styles.wrap}>
          <Button label={capacity === undefined ? uiCopy("Đặt giờ mỗi tuần") : uiCopy("Sửa giờ mỗi tuần")} secondary disabled={saving}
            onPress={() => { setHours(hoursInput(capacity)); setError(""); setEditing(member._id); }} />
        </View>}
      </View>;
    })}
  </>;
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 13, gap: 8 },
  week: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  weekCopy: { flex: 1, alignItems: "center", gap: 2 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  hours: { color: colors.primaryDark, fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
  overload: { color: tones.clay.ink, backgroundColor: tones.clay.paper, fontSize: 13, fontWeight: "700", borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4 },
  track: { height: 7, borderRadius: 5, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.primary, borderRadius: 5 },
  alertFill: { backgroundColor: tones.clay.ink },
});
