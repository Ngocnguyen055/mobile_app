import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScheduleOverride, SchedulePreview, ScheduleWindow } from "../../../shared/taskSchedule.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { formatScheduleDuration } from "../../domain/taskSchedule.ts";
import { styles } from "../../styles/app.ts";
import { colors, displayFont, tones } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import { formatViDateTime, parseViDateTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import ScheduleImpactDiagram from "./ScheduleImpactDiagram.tsx";
import ScheduleOverlapReview from "./ScheduleOverlapReview.tsx";

const dateLabel = (value?: string | null) => value ? formatViDateTime(value) : "Chưa có mốc";

function DateRange({ label, window, old }: { label: string; window: ScheduleWindow; old?: boolean }) {
  return <View style={s.range}>
    <Text style={styles.muted}>{label}</Text>
    <Text style={old ? s.oldDate : s.newDate}>Bắt đầu · {dateLabel(window.startsAt)}</Text>
    <Text style={old ? s.oldDate : s.newDate}>Kết thúc · {dateLabel(window.dueAt)}</Text>
  </View>;
}

type EditableWindow = SchedulePreview["editable"][number];

function ManualScheduleEditor({ item, saving, onCancel, onVerify }: {
  item: EditableWindow; saving: boolean; onCancel: () => void; onVerify: (window: ScheduleOverride) => void;
}) {
  const start = item.window.startsAt ? formatViDateTime(item.window.startsAt) : "";
  const end = item.window.dueAt ? formatViDateTime(item.window.dueAt) : "";
  const [startsAt, setStartsAt] = useState(start);
  const [dueAt, setDueAt] = useState(end);
  const [error, setError] = useState("");
  const verify = () => {
    try {
      const from = startsAt === start && item.window.startsAt ? item.window.startsAt : parseViDateTime(startsAt).toISOString();
      const to = dueAt === end && item.window.dueAt ? item.window.dueAt : parseViDateTime(dueAt).toISOString();
      if (Date.parse(from) >= Date.parse(to)) throw new Error("Giờ kết thúc phải sau giờ bắt đầu.");
      setError("");
      onVerify({ taskId: item.taskId, startsAt: from, dueAt: to });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kiểm tra lại thời gian.");
    }
  };
  return <View style={s.manual}>
    <NativeDateTimeField label="Bắt đầu đề xuất" value={startsAt} onChange={setStartsAt} disabled={saving} />
    <NativeDateTimeField label="Kết thúc đề xuất" value={dueAt} onChange={setDueAt} disabled={saving} />
    {!!error && <Text accessibilityLiveRegion="polite" style={s.issueText}>{error}</Text>}
    <View style={styles.wrap}>
      <Button label="Hủy sửa" secondary disabled={saving} onPress={onCancel} />
      <Button label={saving ? "Đang kiểm tra…" : "Kiểm tra lịch"} icon="check" disabled={saving} onPress={verify} />
    </View>
  </View>;
}

export default function TaskScheduleReview({ preview, members, saving, focus, onFocus, onEditRoot, onEditingChange, onVerify }: {
  preview: SchedulePreview;
  members: User[];
  saving: boolean;
  focus: string | null;
  onFocus: (name: string | null) => void;
  onEditRoot: () => void;
  onEditingChange: (editing: boolean) => void;
  onVerify: (overrides: ScheduleOverride[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); }, [preview]);
  const membersById = new Map(members.map((member) => [member._id, member.name]));
  const renderIssues = (items: SchedulePreview["issues"]) => items.map((issue, index) => <View key={`${issue.taskId}-${index}`} style={s.issue}>
    <View style={s.rowTitle}><Icon name="alert-triangle" color={colors.dangerDark} size={17} /><Text style={s.issueTitle}>{issue.title}</Text></View>
    <Text style={s.issueText}>{issue.message}</Text>
    {!!issue.earliestAt && <Text style={s.issueTitle}>Mốc sớm nhất có thể chọn · {formatViDateTime(Math.ceil(Date.parse(issue.earliestAt) / 60_000) * 60_000)}</Text>}
  </View>);
  if (focus === "overlaps") return <ScheduleOverlapReview conflicts={preview.conflicts} members={membersById} onSelect={onFocus} />;

  const node = preview.flow.find(({ taskId }) => taskId === focus);
  if (node) {
    const root = node.taskId === preview.taskId;
    const move = preview.moves.find(({ taskId }) => taskId === focus);
    const item = preview.editable.find(({ taskId }) => taskId === focus);
    const manual = preview.overrides.some(({ taskId }) => taskId === focus);
    const hasOverlap = preview.conflicts.some((row) => row.taskId === focus || row.otherTaskId === focus);
    const duration = Date.parse(node.window.dueAt ?? "") - Date.parse(node.window.startsAt ?? "");
    const setEditingMode = (value: boolean) => { setEditing(value); onEditingChange(value); };
    const otherOverrides = () => preview.overrides.filter(({ taskId }) => taskId !== focus);
    return <>
      <View style={s.card}>
        <View style={s.rowTitle}>
          <Text accessibilityRole="header" style={[s.detailTitle, styles.contactText]}>{node.title}</Text>
          <Text style={s.status}>{root ? "Việc gốc" : manual ? "Sửa tay" : move ? "Đổi lịch" : "Giữ lịch"}</Text>
        </View>
        <Text style={styles.muted}>{node.assigneeId ? (membersById.get(node.assigneeId) ?? "Thành viên dự án") : "Chưa phân công"}</Text>
        {(root || move) && <DateRange label="Lịch hiện tại" window={root ? preview.before : move!.before} old />}
        <DateRange label={root || move ? "Lịch đề xuất" : "Lịch đang giữ"} window={node.window} />
        {duration > 0 && <Text style={styles.muted}>Thời lượng · {formatScheduleDuration(duration)}</Text>}
        {renderIssues(preview.issues.filter(({ taskId }) => taskId === focus))}
        {root ? <Button label="Sửa việc gốc" icon="edit-3" secondary disabled={saving} onPress={onEditRoot} /> : item && (
          editing ? <ManualScheduleEditor item={item} saving={saving} onCancel={() => setEditingMode(false)}
            onVerify={(row) => onVerify([...otherOverrides(), row])} /> : <View style={styles.wrap}>
            <Button label="Chỉnh lịch" icon="edit-3" secondary disabled={saving} onPress={() => setEditingMode(true)} />
            {manual && <Button label="Dùng lịch tự tính" secondary disabled={saving} onPress={() => onVerify(otherOverrides())} />}
          </View>
        )}
      </View>
      {!!node.links.length && <View style={s.card}>
        <Text accessibilityRole="header" style={styles.strong}>Phụ thuộc vào</Text>
        {node.links.map((link, index) => {
          const visible = preview.flow.some(({ taskId }) => taskId === link.predecessorId);
          return <Pressable key={`${link.predecessorId}:${index}`} disabled={saving || editing || !visible}
            accessibilityRole={visible ? "button" : undefined} onPress={() => onFocus(link.predecessorId)} style={s.incoming}>
            <Text style={s.status}>{link.type}{link.lagMinutes ? ` · ${formatDependencyLag(link.lagMinutes)}` : ""}</Text>
            <Text style={[styles.muted, styles.contactText]}>{dependencyCondition(link.type, link.title)}</Text>
            {visible && <Icon name="chevron-right" size={16} />}
          </Pressable>;
        })}
      </View>}
      {hasOverlap && <Button label="Xem các khoảng trùng giờ" icon="clock" secondary disabled={saving || editing} onPress={() => onFocus("overlaps")} />}
    </>;
  }

  const endChanged = preview.finishBefore !== preview.finishAfter;
  return <>
    <View style={s.summary}>
      <Text accessibilityRole="header" style={s.summaryTitle}>{preview.moves.length ? `${preview.moves.length} việc đổi lịch theo` : "Lịch đề xuất"}</Text>
      {!!preview.finishAfter && !preview.issues.length && <View style={s.finish}>
        <Text style={s.summaryNote}>Mốc cuối của lịch công việc</Text>
        {endChanged && !!preview.finishBefore && <Text style={s.summaryNote}>Trước · {dateLabel(preview.finishBefore)}</Text>}
        <Text style={s.summaryDate}>{endChanged ? "Sau · " : ""}{dateLabel(preview.finishAfter)}</Text>
      </View>}
      {!!preview.conflicts.length && <Pressable accessibilityRole="button" style={s.warningLink} disabled={saving} onPress={() => onFocus("overlaps")}>
        <Icon name="clock" size={16} color={colors.highlight} />
        <Text style={s.warningText}>{preview.conflicts.length} khoảng trùng giờ</Text>
        <Icon name="chevron-right" size={16} color={colors.highlight} />
      </Pressable>}
    </View>
    <ScheduleImpactDiagram preview={preview} members={membersById} onSelect={(id) => { if (!saving) onFocus(id); }} />
    {!!preview.overrides.length && <Button label="Bỏ tất cả mốc sửa tay" icon="rotate-ccw" secondary disabled={saving} onPress={() => onVerify([])} />}
  </>;
}

const s = StyleSheet.create({
  summary: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.workspace },
  summaryTitle: { color: colors.onWorkspace, fontFamily: displayFont, fontSize: 20, fontWeight: "700" },
  summaryNote: { color: colors.onWorkspaceMuted, fontSize: 13, lineHeight: 19 },
  summaryDate: { color: colors.highlight, fontSize: 16, fontWeight: "700" },
  finish: { borderTopWidth: 1, borderTopColor: colors.workspaceBorder, paddingTop: 5, gap: 2 },
  warningLink: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 6 },
  warningText: { color: colors.highlight, fontWeight: "700", flex: 1 },
  detailTitle: { color: colors.text, fontWeight: "800", fontSize: 16 },
  card: { padding: 12, gap: 5, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.surface },
  range: { marginTop: 4, gap: 2 },
  oldDate: { color: colors.textSoft, fontSize: 13 },
  newDate: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  rowTitle: { flexDirection: "row", alignItems: "center", gap: 7 },
  status: { color: tones.leaf.ink, backgroundColor: tones.leaf.paper, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, fontSize: 11, fontWeight: "700" },
  incoming: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  issue: { padding: 12, borderRadius: 11, backgroundColor: colors.dangerSoft, gap: 5 },
  issueTitle: { color: colors.dangerDark, flexShrink: 1, fontWeight: "700" },
  issueText: { color: colors.dangerDark, fontSize: 13 },
  manual: { padding: 10, backgroundColor: colors.surfaceMuted, borderRadius: 8, gap: 7 },
});
