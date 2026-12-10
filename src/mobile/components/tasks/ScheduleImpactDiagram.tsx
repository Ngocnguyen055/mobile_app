import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ScheduleFlowNode, SchedulePreview } from "../../../shared/taskSchedule.ts";
import { formatDependencyLag } from "../../domain/taskDependencies.ts";
import { colors, displayFont, tones } from "../../styles/theme.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";

const cardHeight = 74;
const betweenRows = 37;
const side = 18;
const gutter = 14;
const minCardWidth = 138;

function segment(x1: number, y1: number, x2: number, y2: number, color: string) {
  return {
    position: "absolute" as const,
    left: Math.min(x1, x2) - (x1 === x2 ? 1 : 0),
    top: Math.min(y1, y2) - (y1 === y2 ? 1 : 0),
    width: Math.max(2, Math.abs(x1 - x2)),
    height: Math.max(2, Math.abs(y1 - y2)),
    backgroundColor: color,
  };
}

function diagramLayout(nodes: readonly ScheduleFlowNode[], viewport: number) {
  const layers = new Map<number, ScheduleFlowNode[]>();
  for (const node of nodes) {
    const row = layers.get(node.level);
    if (row) row.push(node);
    else layers.set(node.level, [node]);
  }
  const rows = [...layers.values()];
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const width = Math.max(viewport, 2 * side + columns * minCardWidth + (columns - 1) * gutter);
  const cardWidth = Math.min(278, (width - 2 * side - (columns - 1) * gutter) / columns);
  const positions = new Map<string, { x: number; y: number; row: number }>();
  rows.forEach((row, index) => {
    const left = (width - (row.length * cardWidth + (row.length - 1) * gutter)) / 2;
    row.forEach((node, column) => positions.set(node.taskId, { x: left + column * (cardWidth + gutter), y: 6 + index * (cardHeight + betweenRows), row: index }));
  });
  const height = rows.length * (cardHeight + betweenRows) - betweenRows + 13;
  return { positions, cardWidth, width, height };
}

export default function ScheduleImpactDiagram({ preview, members, selectedTaskId, onSelect }: {
  preview: SchedulePreview;
  members: ReadonlyMap<string, string>;
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
}) {
  const uiCopy = useUiCopy();
  const [viewport, setViewport] = useState(300);
  const { positions, cardWidth, width, height } = diagramLayout(preview.flow, viewport);
  const moves = new Map(preview.moves.map((move) => [move.taskId, move]));
  const flagged = new Set(preview.issues.map(({ taskId }) => taskId));
  const conflicts = new Set(preview.conflicts.flatMap(({ taskId, otherTaskId }) => [taskId, otherTaskId]));
  const edges = preview.flow.flatMap((node) => node.links.flatMap((link) => {
    const from = positions.get(link.predecessorId);
    const to = positions.get(node.taskId);
    if (!from || !to) return [];
    return [{ node, link, from, to }];
  }));
  return <View style={s.panel} onLayout={({ nativeEvent }) => setViewport(nativeEvent.layout.width)}>
    <View style={s.heading}>
      <Icon name="git-merge" size={21} color={colors.primaryDark} />
      <Text accessibilityRole="header" style={s.title}>{uiCopy("Chuỗi tác động")}</Text>
    </View>
    <Text style={s.hint}>{width > viewport + 2 ? uiCopy("Vuốt ngang để xem các nhánh. Chạm vào một việc để xem lịch.") : uiCopy("Chạm vào một việc để xem lịch và điều kiện liên kết.")}</Text>
    <ScrollView horizontal nestedScrollEnabled scrollEnabled={width > viewport + 2} showsHorizontalScrollIndicator={width > viewport + 2}>
      <View style={{ width, height }}>
        {edges.map(({ node, link, from, to }, index) => {
          const sourceX = from.x + cardWidth / 2;
          const targetX = to.x + cardWidth / 2;
          const endY = to.y - 3;
          const startY = from.y + cardHeight;
          const rowBelow = to.row === from.row + 1;
          const straight = rowBelow && sourceX === targetX;
          const elbowY = startY + 9 + (index % 3) * 5;
          const railX = width - 5 - (index % 3) * 4;
          const nearTarget = endY - 9;
          const binding = moves.get(node.taskId)?.cause?.predecessorId === link.predecessorId;
          const color = binding ? colors.accent : colors.textSoft;
          const labels = `${link.type}${link.lagMinutes ? ` · ${formatDependencyLag(link.lagMinutes)}` : ""}`;
          const lines = rowBelow ? [segment(sourceX, startY, sourceX, elbowY, color), segment(sourceX, elbowY, targetX, elbowY, color), segment(targetX, elbowY, targetX, endY, color)] :
            [segment(sourceX, startY, sourceX, elbowY, color), segment(sourceX, elbowY, railX, elbowY, color), segment(railX, elbowY, railX, nearTarget, color),
              segment(railX, nearTarget, targetX, nearTarget, color), segment(targetX, nearTarget, targetX, endY, color)];
          return <View key={`${link.predecessorId}:${node.taskId}:${index}`} pointerEvents="none" style={StyleSheet.absoluteFill}>
            {lines.map((line, part) => <View key={part} style={line} />)}
            <View style={[s.arrow, { left: targetX - 4, top: endY - 5, borderTopColor: color }]} />
            {straight && <Text style={[s.edgeLabel, { left: targetX + 8, top: startY + 8 }]}>{labels}</Text>}
          </View>;
        })}
        {preview.flow.map((node) => {
          const { x, y } = positions.get(node.taskId)!;
          const root = node.taskId === preview.taskId;
          const mode = moves.get(node.taskId)?.mode;
          const error = flagged.has(node.taskId);
          const overlap = conflicts.has(node.taskId);
          const label = error ? uiCopy("Cần chỉnh") : root ? uiCopy("Việc gốc") : mode === "manual" ? uiCopy("Sửa tay") : mode ? uiCopy("Đổi lịch") : uiCopy("Giữ lịch");
          const finish = node.window.dueAt ? formatViDateTime(node.window.dueAt).replace(/\/\d{4}(?= )/, "") : "";
          return <Pressable key={node.taskId} onPress={() => onSelect(node.taskId)} accessibilityRole="button"
            accessibilityState={{ selected: selectedTaskId === node.taskId }}
            accessibilityLabel={uiCopy("{0}. {1}{2}{3}. Xem chi tiết lịch", node.title, label, finish ? uiCopy(". Hạn {0}", finish) : "", overlap ? uiCopy(". Có trùng giờ") : "")}
            style={({ pressed }) => [s.node, root && s.root, mode && s.moved, selectedTaskId === node.taskId && s.selected, error && s.issue, pressed && s.pressed, { left: x, top: y, width: cardWidth }]}>
            <View style={s.meta}>
              <Text numberOfLines={1} style={[s.state, root && s.rootMeta]}>{label}</Text>
              {overlap && <Icon name="clock" size={13} color={root ? colors.highlight : tones.ochre.ink} />}
              {!!finish && <Text numberOfLines={1} style={[s.finish, root && s.rootMeta]}>{cardWidth >= 190 ? uiCopy("Hạn {0}", finish) : finish}</Text>}
            </View>
            <Text numberOfLines={2} style={[s.nodeTitle, root && s.rootTitle]}>{node.title}</Text>
            {!!node.assigneeId && !!members.get(node.assigneeId) && <Text numberOfLines={1} style={[s.person, root && s.rootMeta]}>{members.get(node.assigneeId)}</Text>}
          </Pressable>;
        })}
      </View>
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.surfaceMuted, borderRadius: 13, borderWidth: 1, borderColor: colors.border, paddingVertical: 10 },
  heading: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12 },
  title: { fontFamily: displayFont, fontWeight: "800", letterSpacing: -0.3, fontSize: 20, color: colors.text },
  hint: { fontSize: 12, lineHeight: 17, color: colors.textSoft, marginHorizontal: 12, marginBottom: 8 },
  node: { position: "absolute", height: cardHeight, paddingHorizontal: 9, paddingVertical: 5, justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  root: { backgroundColor: colors.workspace, borderColor: colors.workspace },
  moved: { backgroundColor: tones.leaf.paper, borderColor: colors.primaryBorder },
  issue: { borderColor: colors.danger, borderWidth: 2 },
  selected: { borderColor: colors.accent, borderWidth: 2 },
  pressed: { opacity: 0.76 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4 },
  state: { fontSize: 11, fontWeight: "700", color: colors.primaryDark },
  finish: { color: colors.textSoft, fontSize: 11, flexShrink: 1, marginLeft: "auto" },
  rootMeta: { color: colors.onWorkspaceMuted },
  nodeTitle: { fontSize: 12, lineHeight: 15, fontWeight: "800", color: colors.text },
  rootTitle: { color: colors.onWorkspace },
  person: { color: colors.textSoft, fontSize: 11, lineHeight: 15 },
  arrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 6, borderLeftColor: "transparent", borderRightColor: "transparent" },
  edgeLabel: { position: "absolute", fontSize: 11, color: colors.primaryDark, backgroundColor: colors.surfaceMuted, paddingHorizontal: 4 },
});
