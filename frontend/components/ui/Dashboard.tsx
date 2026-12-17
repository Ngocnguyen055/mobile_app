import { useUiCopy } from "../../services/language.ts";
import { Children, isValidElement, useState, type PropsWithChildren, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, spacing, tones } from "../../styles/theme.ts";
import Icon, { type IconName } from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

type Tone = keyof typeof tones;

export function CardGrid({ children, columns = 4, mobileColumns = 2, minCardWidth = 160 }: PropsWithChildren<{
  columns?: 2 | 3 | 4; mobileColumns?: 1 | 2; minCardWidth?: number;
}>) {
  const { width } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const available = measured || Math.max(1, width - spacing.gutter * 2);
  const count = width < 768 ? (available < 296 ? 1 : mobileColumns) : Math.min(columns, Math.max(1, Math.floor((available + 12) / minCardWidth)));
  const cell = Math.max(1, Math.floor((available - (count - 1) * 12) / count));
  return <View style={s.grid} onLayout={({ nativeEvent }) => setMeasured(nativeEvent.layout.width)}>
    {Children.toArray(children).map((child, index) => <View key={isValidElement(child) ? child.key : index} style={{ width: cell }}>{child}</View>)}
  </View>;
}

export function DetailSheet({ title, onClose, children }: PropsWithChildren<{ title: string; onClose: () => void }>) {
  const uiCopy = useUiCopy();
  return <Modal transparent animationType="slide" onRequestClose={onClose}>
    <View style={s.sheetOverlay}>
      <Pressable onPress={onClose} style={StyleSheet.absoluteFill} accessibilityLabel={uiCopy("Đóng chi tiết")} />
      <SafeAreaView edges={["left", "right", "bottom"]} style={s.sheet}>
        <View style={s.sheetHeader}>
          <Text style={s.sheetTitle} accessibilityRole="header">{title}</Text>
          <IconButton icon="x" label={uiCopy("Đóng")} onPress={onClose} />
        </View>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetContent}>{children}</ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}

export function ProgressTrack({ value, tone = "leaf", label }: { value: number; tone?: Tone; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: clamped }}>
    <View style={[s.fill, { width: `${clamped}%`, backgroundColor: tones[tone].ink }]} />
  </View>;
}

export function MetricCard({ label, value, icon, tone = "leaf", badge, progress, onPress, compact, dense, selected }: {
  label: string; value: number | string; icon: IconName; tone?: Tone; badge?: string; progress?: number; onPress?: () => void; compact?: boolean;
  /** Small stat tile for a single horizontal row. */ dense?: boolean;
  /** Highlights the tile whose filter is currently applied. */ selected?: boolean;
}) {
  const content = dense ? <>
    <View style={[s.icon, s.iconDense, { backgroundColor: tones[tone].paper }]}><Icon name={icon} size={15} color={tones[tone].ink} /></View>
    <Text style={[s.number, s.numberDense]} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
    <Text style={[s.label, s.labelDense]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    {progress !== undefined && <ProgressTrack value={progress} tone={tone} label={label} />}
  </> : <>
    <View style={s.metricHeader}>
      <View style={[s.icon, { backgroundColor: tones[tone].paper }]}><Icon name={icon} size={18} color={tones[tone].ink} /></View>
      {!!badge && <Text style={[s.badge, { color: tones[tone].ink, backgroundColor: tones[tone].paper }]}>{badge}</Text>}
    </View>
    <Text style={s.number} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
    <Text style={s.label}>{label}</Text>
    {progress !== undefined && <ProgressTrack value={progress} tone={tone} label={label} />}
  </>;
  const frame = [s.metric, compact && s.metricCompact, dense && s.metricDense, selected && { borderColor: tones[tone].ink, borderWidth: 2 }];
  return onPress ? <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={`${label}, ${value}${badge ? `. ${badge}` : ""}`}
    onPress={onPress} style={({ pressed }) => [...frame, pressed && s.pressed]}>{content}</Pressable> : <View style={frame}>{content}</View>;
}

export function BentoCard({ title, detail, icon, tone = "leaf", onPress }: { title: string; detail?: string; icon: IconName; tone?: Tone; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.bento, pressed && s.pressed]}>
    <View style={s.metricHeader}>
      <View style={[s.icon, { backgroundColor: tones[tone].paper }]}><Icon name={icon} size={18} color={tones[tone].ink} /></View>
      <Icon name="chevron-right" size={18} />
    </View>
    <Text style={s.bentoTitle}>{title}</Text>
    {!!detail && <Text style={s.label} numberOfLines={2}>{detail}</Text>}
  </Pressable>;
}

type Column = { label: string; width: number; numeric?: boolean };
type TableRow = { id: string; cells: ReactNode[]; label?: string; selected?: boolean; onPress?: () => void };

export function CompactTable({ columns, rows }: { columns: Column[]; rows: TableRow[] }) {
  const [measured, setMeasured] = useState(0);
  const minimum = columns.reduce((sum, column) => sum + column.width, 0);
  const contentWidth = Math.max(measured, minimum);
  const rowCells = (cells: ReactNode[], header = false) => columns.map(({ label, width, numeric }, index) => (
    <View key={label} style={[s.cell, { flexBasis: width, alignItems: numeric ? "flex-end" : "flex-start" }]}>
      {header || typeof cells[index] === "string" || typeof cells[index] === "number" ?
        <Text style={[header ? s.tableHeaderText : s.cellText, !header && index === 0 && s.mainCell, numeric && s.numeric]}>{header ? label : cells[index]}</Text> : cells[index]}
    </View>
  ));
  return <View style={s.table} onLayout={({ nativeEvent }) => setMeasured(nativeEvent.layout.width)}>
    <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={contentWidth > measured + 1} scrollEnabled={contentWidth > measured + 1}>
      <View style={{ width: contentWidth }}>
        <View style={[s.tableRow, s.tableHeader]}>{rowCells([], true)}</View>
        {rows.map((row) => row.onPress ? <Pressable key={row.id} accessibilityRole="button" accessibilityState={{ selected: row.selected }} accessibilityLabel={row.label}
          style={({ pressed }) => [s.tableRow, row.selected && s.selected, pressed && s.pressed]} onPress={row.onPress}>{rowCells(row.cells)}</Pressable> :
          <View key={row.id} style={s.tableRow}>{rowCells(row.cells)}</View>)}
      </View>
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  metric: { flex: 1, minHeight: 124, gap: 5, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 12 },
  metricCompact: { minHeight: 100, padding: 8, gap: 2 },
  metricDense: { minHeight: 0, paddingVertical: 10, paddingHorizontal: 6, gap: 3, alignItems: "center", borderRadius: radius.control + 2 },
  iconDense: { width: 28, height: 28, borderRadius: 8 },
  numberDense: { fontSize: 20, lineHeight: 24 },
  labelDense: { fontSize: 12.5, lineHeight: 15, textAlign: "center" },
  metricHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5 },
  icon: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  badge: { fontSize: 12, fontWeight: "700", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3, flexShrink: 1 },
  number: { color: colors.text, fontWeight: "800", fontSize: 27, fontVariant: ["tabular-nums"] },
  label: { color: colors.textSoft, fontSize: 12, lineHeight: 16 },
  track: { alignSelf: "stretch", backgroundColor: colors.surfaceMuted, height: 5, borderRadius: 4, marginTop: 3, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  bento: { flex: 1, minHeight: 112, padding: 12, gap: 6, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border },
  bentoTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  pressed: { backgroundColor: colors.surfaceMuted, opacity: 0.85 },
  table: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, overflow: "hidden" },
  tableRow: { flexDirection: "row", alignItems: "center", minHeight: 48, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  tableHeader: { backgroundColor: colors.surfaceMuted, minHeight: 38 },
  tableHeaderText: { color: colors.textSoft, fontSize: 12, fontWeight: "800" },
  cell: { flexGrow: 1, paddingHorizontal: 10, paddingVertical: 8, justifyContent: "center" },
  cellText: { color: colors.textSoft, fontSize: 12 },
  mainCell: { color: colors.text, fontWeight: "700" },
  numeric: { textAlign: "right", fontVariant: ["tabular-nums"] },
  selected: { backgroundColor: colors.primarySoft },
  sheetOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.background, maxHeight: "86%", borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  sheetHeader: { paddingHorizontal: 16, paddingVertical: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text, flex: 1 },
  sheetContent: { padding: 16, gap: 12 },
});
