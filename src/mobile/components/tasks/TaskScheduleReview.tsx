import { uiCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScheduleOverride, SchedulePreview, ScheduleWindow } from "../../../shared/taskSchedule.ts";
import { dependencyCondition, formatDependencyLag } from "../../domain/taskDependencies.ts";
import { formatScheduleDuration } from "../../domain/taskSchedule.ts";
import { styles } from "../../styles/app.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import { formatViDateTime, formatViTime, formatWeekdayDate, parseViDateTime, sameDay } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";
import NativeDateTimeField from "../ui/NativeDateTimeField.tsx";
import { CompactTable } from "../ui/Dashboard.tsx";
import ScheduleImpactDiagram from "./ScheduleImpactDiagram.tsx";
import ScheduleImpactTimeline from "./ScheduleImpactTimeline.tsx";
import ScheduleOverlapReview from "./ScheduleOverlapReview.tsx";
import { errorMessage } from "../../utils/errors.ts";

const dateLabel = (value?: string | null) => value ? formatViDateTime(value) : uiCopy("Chưa có mốc");
export type ScheduleOverviewView = "timeline" | "diagram" | "table" | "moves" | "manual" | "issues";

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
  const { language } = useLanguage();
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

  const moved = new Map(preview.moves.map((row) => [row.taskId, row]));
  const fixed = new Set(preview.overrides.map((row) => row.taskId));
  const flagged = new Set(preview.issues.map((row) => row.taskId));
  const others = preview.moves.filter(({ taskId }) => taskId !== preview.taskId).length;
  const visible = preview.flow.filter(({ taskId }) => overviewView === "moves" ? moved.has(taskId) :
    overviewView === "manual" ? fixed.has(taskId) : overviewView === "issues" ? flagged.has(taskId) : true);
  // Lead with the conclusion: how far the last milestone of the work schedule moves.
  const shift = preview.finishBefore && preview.finishAfter ? Date.parse(preview.finishAfter) - Date.parse(preview.finishBefore) : 0;
  const headline = flagged.size ? uiCopy("Cần chỉnh {0} việc trước khi áp dụng", flagged.size)
    : shift > 0 ? uiCopy("Mốc cuối muộn {0}", formatScheduleDuration(shift))
    : shift < 0 ? uiCopy("Mốc cuối sớm {0}", formatScheduleDuration(shift))
    : uiCopy("Mốc cuối không đổi");
  const counts = [
    others ? uiCopy("{0} việc khác bị dời", others) : uiCopy("Không dời việc khác"),
    preview.overrides.length ? uiCopy("{0} việc sửa tay", preview.overrides.length) : "",
  ].filter(Boolean).join(" · ");
  const listModes = [["table", uiCopy("Tất cả")], ["moves", uiCopy("Đổi lịch")], ["manual", uiCopy("Sửa tay")], ["issues", uiCopy("Cần chỉnh")]] as const;
  const listMode = overviewView !== "diagram" && overviewView !== "timeline";
  const firstConflict = preview.conflicts[0];
  const conflictName = firstConflict ? membersById.get(firstConflict.assigneeId) ?? uiCopy("Thành viên dự án") : "";
  const conflictDuration = firstConflict && formatScheduleDuration(Date.parse(firstConflict.dueAt) - Date.parse(firstConflict.startsAt));
  const conflictRange = firstConflict && (sameDay(firstConflict.startsAt, firstConflict.dueAt)
    ? `${formatViTime(firstConflict.startsAt)} – ${formatViTime(firstConflict.dueAt)}`
    : `${dateLabel(firstConflict.startsAt)} – ${dateLabel(firstConflict.dueAt)}`);
  return <>
    <View style={s.lead}>
      {!!preview.finishAfter && <Text style={s.leadDate}>{formatWeekdayDate(preview.finishAfter, language)}</Text>}
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.headline, !!flagged.size && s.headlineDanger]}>{headline}</Text>
      <Text style={s.leadMeta}>{counts}</Text>
      {!!preview.finishAfter && !preview.issues.length && <Text style={s.leadMeta}>
        {shift && preview.finishBefore ? `${dateLabel(preview.finishBefore)} → ` : uiCopy("Mốc cuối ·") + " "}<Text style={s.leadStrong}>{dateLabel(preview.finishAfter)}</Text>
      </Text>}
    </View>
    {!!flagged.size && <Pressable accessibilityRole="button" disabled={saving} style={({ pressed }) => [s.alertRow, pressed && s.pressed]}
      onPress={() => flagged.size === 1 ? onFocus(preview.issues[0].taskId) : onOverviewViewChange("issues")}>
      <Icon name="alert-circle" color={colors.danger} size={24} />
      <View style={styles.contactText}>
        <Text style={s.alertTitle}>{flagged.size === 1 ? uiCopy("Mở việc cần chỉnh") : uiCopy("Xem các việc cần chỉnh")}</Text>
        <Text style={s.alertMeta}>{uiCopy("Vi phạm ràng buộc bắt buộc · chặn lưu")}</Text>
      </View>
      <Icon name="arrow-right" color={colors.text} size={20} />
    </Pressable>}
    <View accessibilityRole="tablist" style={s.tabs}>
      {([["timeline", uiCopy("Dòng thời gian")], ["table", uiCopy("Danh sách")], ["diagram", uiCopy("Sơ đồ")]] as const).map(([value, label]) => {
        const active = value === "table" ? listMode : overviewView === value;
        return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }} disabled={saving}
          onPress={() => onOverviewViewChange(value)} style={s.tab}>
          <Text style={[s.tabText, active && s.tabTextActive]}>{label}</Text>
          <View style={[s.tabLine, active && s.tabLineActive]} />
        </Pressable>;
      })}
    </View>
    {overviewView === "timeline" && <ScheduleImpactTimeline preview={preview} onSelect={onFocus} disabled={saving} />}
    {firstConflict && <Pressable accessibilityRole="button" disabled={saving} style={({ pressed }) => [s.alertRow, s.warningRow, pressed && s.pressed]} onPress={() => onFocus("overlaps")}>
      <Icon name="alert-triangle" color={colors.warning} size={24} />
      <View style={styles.contactText}>
        <Text style={s.warnTitle}>{preview.conflicts.length === 1
          ? uiCopy("{0} trùng lịch {1}", conflictName, conflictDuration ?? "")
          : uiCopy("{0} khoảng trùng giờ", preview.conflicts.length)}</Text>
        <Text style={s.alertMeta}>{firstConflict.otherTitle} · {conflictRange}</Text>
      </View>
      <Icon name="arrow-right" color={colors.text} size={20} />
    </Pressable>}
    {overviewView === "diagram" && <ScheduleImpactDiagram preview={preview} members={membersById} selectedTaskId={selectedTaskId} onSelect={(id) => { if (!saving) onFocus(id); }} />}
    {listMode && <>
      <View style={styles.wrap}>
        {listModes.map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: overviewView === value }} disabled={saving}
          onPress={() => onOverviewViewChange(value)} style={[s.chip, overviewView === value && s.chipActive]}>
          <Text style={[s.chipText, overviewView === value && s.chipTextActive]}>{label}</Text>
        </Pressable>)}
      </View>
      {visible.length ? visible.map((node) => {
        const root = node.taskId === preview.taskId;
        const before = root ? preview.before.dueAt : moved.get(node.taskId)?.before.dueAt ?? (moved.has(node.taskId) ? null : node.window.dueAt);
        const delta = before && node.window.dueAt ? Date.parse(node.window.dueAt) - Date.parse(before) : 0;
        const label = flagged.has(node.taskId) ? uiCopy("Cần chỉnh") : root ? uiCopy("Việc gốc") : fixed.has(node.taskId) ? uiCopy("Sửa tay") : moved.has(node.taskId) ? uiCopy("Đổi lịch") : uiCopy("Giữ lịch");
        return <Pressable key={node.taskId} accessibilityRole="button" accessibilityLabel={uiCopy("Xem lịch {0}", node.title)} accessibilityState={{ selected: node.taskId === selectedTaskId }}
          disabled={saving} onPress={() => onFocus(node.taskId)} style={({ pressed }) => [s.moveRow, node.taskId === selectedTaskId && s.moveRowSelected, pressed && s.pressed]}>
          <View style={styles.contactText}>
            <Text style={s.moveTitle} numberOfLines={2}>{node.title}</Text>
            <Text style={[s.moveMeta, flagged.has(node.taskId) && s.moveMetaDanger]}>
              {label}{node.assigneeId ? ` · ${membersById.get(node.assigneeId) ?? uiCopy("Thành viên dự án")}` : ""}
            </Text>
          </View>
          <View style={s.moveDates}>
            {delta !== 0 && <Text style={s.oldDate}>{dateLabel(before)}</Text>}
            <Text style={delta !== 0 ? s.newDate : s.oldDate}>{dateLabel(node.window.dueAt)}</Text>
            {delta !== 0 && <Text style={s.delta}>{delta > 0 ? "+" : "−"}{formatScheduleDuration(delta)}</Text>}
          </View>
          <Icon name="chevron-right" size={18} color={colors.textSoft} />
        </Pressable>;
      }) : <Text style={styles.muted}>{uiCopy("Chưa có công việc trong mục này.")}</Text>}
    </>}
    {!!preview.overrides.length && <Button label={uiCopy("Bỏ tất cả mốc sửa tay")} icon="rotate-ccw" secondary disabled={saving} onPress={() => onVerify([])} />}
  </>;
}

const s = StyleSheet.create({
  lead: { gap: 4, paddingTop: 4, paddingBottom: 8 },
  leadDate: { color: colors.textSoft, fontSize: 15, lineHeight: 22 },
  headline: { color: colors.text, fontSize: 28, lineHeight: 36, fontWeight: "700", letterSpacing: -0.3 },
  headlineDanger: { color: colors.danger },
  leadMeta: { color: colors.textSoft, fontSize: 15, lineHeight: 22, fontVariant: ["tabular-nums"] },
  leadStrong: { color: colors.text, fontWeight: "600" },
  alertRow: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  alertTitle: { color: colors.danger, fontSize: 17, lineHeight: 24, fontWeight: "700" },
  warnTitle: { color: colors.warning, fontSize: 17, lineHeight: 24, fontWeight: "700" },
  warningRow: { backgroundColor: colors.warningSoft, paddingHorizontal: 12, borderRadius: 12, borderColor: "transparent" },
  alertMeta: { color: colors.textSoft, fontSize: 14, lineHeight: 20 },
  tabs: { flexDirection: "row", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  tab: { flex: 1, minHeight: 48, justifyContent: "flex-end" },
  tabText: { color: colors.textSoft, fontSize: 14, fontWeight: "600", paddingBottom: 8, textAlign: "center" },
  tabTextActive: { color: colors.primary },
  tabLine: { height: 3, borderRadius: 2, backgroundColor: "transparent" },
  tabLineActive: { backgroundColor: colors.primary },
  chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  chipText: { color: colors.textSoft, fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: colors.primaryDark },
  moveRow: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  moveRowSelected: { backgroundColor: colors.primarySoft },
  moveTitle: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  moveMeta: { color: colors.textSoft, fontSize: 13, lineHeight: 18 },
  moveMetaDanger: { color: colors.danger, fontWeight: "600" },
  moveDates: { alignItems: "flex-end", gap: 1 },
  delta: { color: colors.warning, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  pressed: { opacity: 0.6 },
  detailTitle: { color: colors.text, fontWeight: "800", fontSize: 16 },
  card: { padding: 12, gap: 5, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.surface },
  range: { marginTop: 4, gap: 2 },
  oldDate: { color: colors.textSoft, fontSize: 13, fontVariant: ["tabular-nums"] },
  newDate: { color: colors.primaryDark, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  rowTitle: { flexDirection: "row", alignItems: "center", gap: 7 },
  status: { color: tones.leaf.ink, backgroundColor: tones.leaf.paper, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, fontSize: 12, fontWeight: "700" },
  incoming: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  issue: { padding: 12, borderRadius: 11, backgroundColor: colors.dangerSoft, gap: 5 },
  issueTitle: { color: colors.dangerDark, flexShrink: 1, fontWeight: "700" },
  issueText: { color: colors.dangerDark, fontSize: 13 },
  manual: { padding: 10, backgroundColor: colors.surfaceMuted, borderRadius: 8, gap: 7 },
});
