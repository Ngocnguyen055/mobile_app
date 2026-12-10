import { uiCopy, useUiCopy } from "../../services/language.ts";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScheduleOverride, SchedulePreview, ScheduleWindow } from "../../../shared/taskSchedule.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { formatScheduleDuration } from "../../domain/taskSchedule.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import { formatViDateTime, parseViDateTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import { CardGrid, CompactTable, MetricCard } from "../ui/Dashboard.tsx";
import ScheduleImpactDiagram from "./ScheduleImpactDiagram.tsx";
import ScheduleOverlapReview from "./ScheduleOverlapReview.tsx";
import { errorMessage } from "../../utils/errors.ts";

const dateLabel = (value?: string | null) => value ? formatViDateTime(value) : uiCopy("Chưa có mốc");
export type ScheduleOverviewView = "diagram" | "table" | "moves" | "manual" | "issues";

function DateRange({ label, window, old }: { label: string; window: ScheduleWindow; old?: boolean }) {
  const uiCopy = useUiCopy();
  return <View style={s.range}>
    <Text style={styles.muted}>{label}</Text>
    <Text style={old ? s.oldDate : s.newDate}>{uiCopy("Bắt đầu ·") + " "}{dateLabel(window.startsAt)}</Text>
    <Text style={old ? s.oldDate : s.newDate}>{uiCopy("Kết thúc ·") + " "}{dateLabel(window.dueAt)}</Text>
  </View>;
}

type EditableWindow = SchedulePreview["editable"][number];

function ManualScheduleEditor({ item, saving, onCancel, onVerify }: {
  item: EditableWindow; saving: boolean; onCancel: () => void; onVerify: (window: ScheduleOverride) => void;
}) {
  const uiCopy = useUiCopy();
  const start = item.window.startsAt ? formatViDateTime(item.window.startsAt) : "";
  const end = item.window.dueAt ? formatViDateTime(item.window.dueAt) : "";
  const [startsAt, setStartsAt] = useState(start);
  const [dueAt, setDueAt] = useState(end);
  const [error, setError] = useState("");
  const verify = () => {
    try {
      const from = startsAt === start && item.window.startsAt ? item.window.startsAt : parseViDateTime(startsAt).toISOString();
      const to = dueAt === end && item.window.dueAt ? item.window.dueAt : parseViDateTime(dueAt).toISOString();
      if (Date.parse(from) >= Date.parse(to)) throw new Error(uiCopy("Giờ kết thúc phải sau giờ bắt đầu."));
      setError("");
      onVerify({ taskId: item.taskId, startsAt: from, dueAt: to });
    } catch (caught) {
      setError(errorMessage(caught, uiCopy("Kiểm tra lại thời gian.")));
    }
  };
  return <View style={s.manual}>
    <NativeDateTimeField label={uiCopy("Bắt đầu đề xuất")} value={startsAt} onChange={setStartsAt} disabled={saving} />
    <NativeDateTimeField label={uiCopy("Kết thúc đề xuất")} value={dueAt} onChange={setDueAt} disabled={saving} />
    {!!error && <Text accessibilityLiveRegion="polite" style={s.issueText}>{error}</Text>}
    <View style={styles.wrap}>
      <Button label={uiCopy("Hủy sửa")} secondary disabled={saving} onPress={onCancel} />
      <Button label={saving ? uiCopy("Đang kiểm tra…") : uiCopy("Kiểm tra lịch")} icon="check" disabled={saving} onPress={verify} />
    </View>
  </View>;
}

export default function TaskScheduleReview({ preview, members, saving, focus, selectedTaskId, onFocus, onEditRoot, onEditingChange, onVerify, overviewView, onOverviewViewChange }: {
  preview: SchedulePreview;
  members: User[];
  saving: boolean;
  focus: string | null;
  selectedTaskId: string | null;
  onFocus: (name: string | null) => void;
  onEditRoot: () => void;
  onEditingChange: (editing: boolean) => void;
  onVerify: (overrides: ScheduleOverride[]) => void;
  overviewView: ScheduleOverviewView;
  onOverviewViewChange: (view: ScheduleOverviewView) => void;
}) {
  const uiCopy = useUiCopy();
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); }, [preview]);
  const membersById = new Map(members.map((member) => [member._id, member.name]));
  const renderIssues = (items: SchedulePreview["issues"]) => items.map((issue, index) => <View key={`${issue.taskId}-${index}`} style={s.issue}>
    <View style={s.rowTitle}><Icon name="alert-triangle" color={colors.dangerDark} size={17} /><Text style={s.issueTitle}>{issue.title}</Text></View>
    <Text style={s.issueText}>{issue.message}</Text>
    {!!issue.earliestAt && <Text style={s.issueTitle}>{uiCopy("Mốc sớm nhất có thể chọn ·") + " "}{formatViDateTime(Math.ceil(Date.parse(issue.earliestAt) / 60_000) * 60_000)}</Text>}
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
    const before = root ? preview.before : move?.before;
    const setEditingMode = (value: boolean) => { setEditing(value); onEditingChange(value); };
    const otherOverrides = () => preview.overrides.filter(({ taskId }) => taskId !== focus);
    return <>
      <View style={s.card}>
        <View style={s.rowTitle}>
          <Text accessibilityRole="header" style={[s.detailTitle, styles.contactText]}>{node.title}</Text>
          <Text style={s.status}>{root ? uiCopy("Việc gốc") : manual ? uiCopy("Sửa tay") : move ? uiCopy("Đổi lịch") : uiCopy("Giữ lịch")}</Text>
        </View>
        <Text style={styles.muted}>{node.assigneeId ? (membersById.get(node.assigneeId) ?? uiCopy("Thành viên dự án")) : uiCopy("Chưa phân công")}</Text>
        {before ? <CompactTable columns={[{ label: uiCopy("Mốc"), width: 68 }, { label: uiCopy("Hiện tại"), width: 103, numeric: true }, { label: uiCopy("Đề xuất"), width: 103, numeric: true }]}
          rows={([{ id: "start", cells: [uiCopy("Bắt đầu"), dateLabel(before.startsAt), dateLabel(node.window.startsAt)] },
            { id: "end", cells: [uiCopy("Kết thúc"), dateLabel(before.dueAt), dateLabel(node.window.dueAt)] }])} /> :
          <DateRange label={uiCopy("Lịch đang giữ")} window={node.window} />}
        {duration > 0 && <Text style={styles.muted}>{uiCopy("Thời lượng ·") + " "}{formatScheduleDuration(duration)}</Text>}
        {renderIssues(preview.issues.filter(({ taskId }) => taskId === focus))}
        {root ? <Button label={uiCopy("Sửa việc gốc")} icon="edit-3" secondary disabled={saving} onPress={onEditRoot} /> : item && (
          editing ? <ManualScheduleEditor item={item} saving={saving} onCancel={() => setEditingMode(false)}
            onVerify={(row) => onVerify([...otherOverrides(), row])} /> : <View style={styles.wrap}>
            <Button label={uiCopy("Chỉnh lịch")} icon="edit-3" secondary disabled={saving} onPress={() => setEditingMode(true)} />
            {manual && <Button label={uiCopy("Dùng lịch tự tính")} secondary disabled={saving} onPress={() => onVerify(otherOverrides())} />}
          </View>
        )}
      </View>
      {!!node.links.length && <View style={s.card}>
        <Text accessibilityRole="header" style={styles.strong}>{uiCopy("Phụ thuộc vào")}</Text>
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
      {hasOverlap && <Button label={uiCopy("Xem các khoảng trùng giờ")} icon="clock" secondary disabled={saving || editing} onPress={() => onFocus("overlaps")} />}
    </>;
  }

  const endChanged = preview.finishBefore !== preview.finishAfter;
  const moved = new Map(preview.moves.map((row) => [row.taskId, row]));
  const fixed = new Set(preview.overrides.map((row) => row.taskId));
  const flagged = new Set(preview.issues.map((row) => row.taskId));
  const downstream = preview.flow.length - 1;
  const visible = preview.flow.filter(({ taskId }) => overviewView === "moves" ? moved.has(taskId) :
    overviewView === "manual" ? fixed.has(taskId) : overviewView === "issues" ? flagged.has(taskId) : true);
  const timeNote = overviewView === "moves" ? uiCopy("Việc đổi lịch") : overviewView === "manual" ? uiCopy("Việc sửa tay") : overviewView === "issues" ? uiCopy("Việc cần chỉnh") : uiCopy("Lịch trong chuỗi");
  return <>
    <CardGrid columns={4} minCardWidth={104}>
      <MetricCard compact label={uiCopy("Việc đổi lịch")} value={preview.moves.length} icon="git-merge" badge={downstream > 0 ? uiCopy("{0} việc trong chuỗi", downstream) : undefined}
        progress={downstream > 0 ? Math.round(preview.moves.length / downstream * 100) : undefined} onPress={() => onOverviewViewChange("moves")} />
      <MetricCard compact label={uiCopy("Việc sửa tay")} value={preview.overrides.length} icon="edit-3" tone="plum" onPress={() => onOverviewViewChange("manual")} />
      <MetricCard compact label={uiCopy("Khoảng trùng giờ")} value={preview.conflicts.length} icon="clock" tone="ochre" badge={preview.conflicts.length ? uiCopy("Xem lịch") : undefined}
        onPress={preview.conflicts.length ? () => onFocus("overlaps") : undefined} />
      <MetricCard compact label={uiCopy("Việc cần chỉnh")} value={flagged.size} icon="alert-circle" tone={flagged.size ? "clay" : "leaf"} badge={flagged.size ? uiCopy("Chặn lưu") : uiCopy("Hợp lệ")}
        onPress={flagged.size ? () => onOverviewViewChange("issues") : undefined} />
    </CardGrid>
    {!!flagged.size && <View style={s.issue}>
      <Text accessibilityLiveRegion="polite" style={s.issueTitle}>{uiCopy("Có") + " "}{flagged.size} {uiCopy("việc cần chỉnh trước khi áp dụng")}</Text>
      <Button label={flagged.size === 1 ? uiCopy("Mở việc cần chỉnh") : uiCopy("Xem các việc cần chỉnh")} icon="alert-circle" secondary disabled={saving}
        onPress={() => flagged.size === 1 ? onFocus(preview.issues[0].taskId) : onOverviewViewChange("issues")} />
    </View>}
    <View style={s.summary}>
      {!!preview.finishAfter && !preview.issues.length && <View style={s.finish}>
        <Text style={styles.muted}>{uiCopy("Mốc cuối của lịch công việc")}</Text>
        <View style={styles.wrap}>
          {endChanged && !!preview.finishBefore && <Text style={styles.muted}>{uiCopy("Trước ·") + " "}{dateLabel(preview.finishBefore)}</Text>}
          <Text style={s.summaryDate}>{endChanged ? "Sau · " : ""}{dateLabel(preview.finishAfter)}</Text>
        </View>
      </View>}
      <View style={styles.wrap}>
        {([["diagram", uiCopy("Sơ đồ"), "git-merge"], ["table", uiCopy("Bảng lịch"), "list"]] as const).map(([value, label, icon]) => (
          <Button key={value} label={label} icon={icon} secondary={value === "diagram" ? overviewView !== value : overviewView === "diagram"}
            disabled={saving} onPress={() => onOverviewViewChange(value)} />
        ))}
      </View>
    </View>
    {overviewView === "diagram" ? <ScheduleImpactDiagram preview={preview} members={membersById} selectedTaskId={selectedTaskId} onSelect={(id) => { if (!saving) onFocus(id); }} /> : <>
      <Text accessibilityRole="header" style={styles.heading}>{timeNote}</Text>
      {visible.length ? <CompactTable columns={[{ label: uiCopy("Công việc"), width: 156 }, { label: uiCopy("Trạng thái"), width: 91 },
        { label: uiCopy("Hạn hiện tại"), width: 108, numeric: true }, { label: uiCopy("Hạn đề xuất"), width: 108, numeric: true }]}
        rows={visible.map((node) => ({ id: node.taskId, label: uiCopy("Xem lịch {0}", node.title), selected: node.taskId === selectedTaskId,
          onPress: saving ? undefined : () => onFocus(node.taskId),
          cells: [node.title, flagged.has(node.taskId) ? uiCopy("Cần chỉnh") : node.taskId === preview.taskId ? uiCopy("Việc gốc") : fixed.has(node.taskId) ? uiCopy("Sửa tay") : moved.has(node.taskId) ? uiCopy("Đổi lịch") : uiCopy("Giữ lịch"),
            dateLabel(node.taskId === preview.taskId ? preview.before.dueAt : moved.get(node.taskId)?.before.dueAt ?? (moved.has(node.taskId) ? null : node.window.dueAt)), dateLabel(node.window.dueAt)],
        }))} /> : <Text style={styles.muted}>{uiCopy("Chưa có công việc trong mục này.")}</Text>}
    </>}
    {!!preview.overrides.length && <Button label={uiCopy("Bỏ tất cả mốc sửa tay")} icon="rotate-ccw" secondary disabled={saving} onPress={() => onVerify([])} />}
  </>;
}

const s = StyleSheet.create({
  summary: { gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  summaryDate: { color: colors.primaryDark, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  finish: { gap: 4 },
  detailTitle: { color: colors.text, fontWeight: "800", fontSize: 16 },
  card: { padding: 12, gap: 5, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.surface },
  range: { marginTop: 4, gap: 2 },
  oldDate: { color: colors.textSoft, fontSize: 13 },
  newDate: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  rowTitle: { flexDirection: "row", alignItems: "center", gap: 7 },
  status: { color: tones.leaf.ink, backgroundColor: tones.leaf.paper, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, fontSize: 12, fontWeight: "700" },
  incoming: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  issue: { padding: 12, borderRadius: 11, backgroundColor: colors.dangerSoft, gap: 5 },
  issueTitle: { color: colors.dangerDark, flexShrink: 1, fontWeight: "700" },
  issueText: { color: colors.dangerDark, fontSize: 13 },
  manual: { padding: 10, backgroundColor: colors.surfaceMuted, borderRadius: 8, gap: 7 },
});
