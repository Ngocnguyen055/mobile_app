import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { ProjectEffort } from "../../../shared/projectTracking.ts";
import { getProjectEffort } from "../../services/api/tracking.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import IconButton from "../ui/IconButton.tsx";
import Icon from "../ui/Icon.tsx";

export default function ProjectEffortPanel({ projectId, onOpen }: {
  projectId: string;
  onOpen: (task: ProjectEffort["over"][number]) => void;
}) {
  const { t } = useLanguage();
  const [revision, reload] = useState(0);
  const [report, setReport] = useState<ProjectEffort>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setReport(undefined);
    setFailed(false);
    void getProjectEffort(projectId, controller.signal).then(data => {
      if (!controller.signal.aborted) setReport(data);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [projectId, revision]);

  const duration = (value: number) => {
    const hours = Math.floor(value / 60);
    const mins = value % 60;
    return [hours ? hours + t(" giờ", "h") : "", mins || !hours ? mins + t(" phút", "m") : ""].filter(Boolean).join(" ");
  };
  return <View style={s.panel}>
    <View style={s.row}>
      <Text accessibilityRole="header" style={s.heading}>{t("Thời gian làm việc", "Work time")}</Text>
      <IconButton label={t("Cập nhật số giờ", "Refresh time totals")} icon="refresh-cw" onPress={() => reload(r => r + 1)} />
    </View>
    {failed ? <Text accessibilityRole="alert" style={s.detail}>{t("Chưa tải được số giờ. Chạm nút cập nhật để thử lại.", "Could not load work time. Tap refresh to retry.")}</Text>
      : !report ? <ActivityIndicator color={colors.primary} /> : <>
        <View style={s.row}>
          {[[t("Đã ghi", "Logged"), duration(report.loggedMinutes)],
            [t("Ước tính đã nhập", "Entered estimates"), duration(report.estimatedMinutes)]].map(([name, value]) =>
            <View key={name} style={s.column}>
              <Text style={s.detail}>{name}</Text>
              <Text style={s.number}>{value}</Text>
            </View>)}
        </View>
        {!!report.unestimatedCount && <Text style={s.detail}>{t(
          `${report.unestimatedCount} việc chưa có ước tính, đã ghi ${duration(report.unestimatedMinutes)}.`,
          `${report.unestimatedCount} tasks without estimates · ${duration(report.unestimatedMinutes)} logged.`)}</Text>}
        {!!report.overCount && <Text style={s.caption}>{t(`Vượt ước tính · ${report.overCount} việc`,
          `Over estimate · ${report.overCount} tasks`)}{report.overCount > 5 && t(" · 5 việc vượt nhiều nhất", " · top 5")}</Text>}
        {report.over.map(row => <Pressable key={row._id} accessibilityRole="button" onPress={() => onOpen(row)}
          style={({ pressed }) => [s.row, s.task, pressed && { backgroundColor: colors.surfaceMuted }]}>
          <Text style={s.title} numberOfLines={2}>{row.title}</Text>
          <Text style={s.delta}>+{duration(row.loggedMinutes - row.estimatedMinutes)}</Text>
          <Icon name="chevron-right" size={16} />
        </Pressable>)}
      </>}
  </View>;
}

const s = StyleSheet.create({
  panel: { paddingVertical: 10, gap: 8 },
  heading: { flex: 1, fontSize: 18, fontWeight: "700", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  column: { flex: 1, gap: 3 },
  number: { color: colors.primaryDark, fontSize: 19, fontWeight: "700", fontVariant: ["tabular-nums"] },
  detail: { color: colors.textSoft, fontSize: 13, lineHeight: 19 },
  caption: { marginTop: 8, color: colors.text, fontWeight: "600" },
  task: { minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  title: { flex: 1, color: colors.text, fontSize: 15 },
  delta: { color: colors.danger, fontWeight: "600", flexShrink: 1 },
});
