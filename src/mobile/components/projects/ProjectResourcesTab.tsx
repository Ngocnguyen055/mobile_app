import React, { memo } from "react";
import { Text, View } from "react-native";

import type { Project } from "../../services/api.ts";
import { styles } from "../../styles/app.ts";
import { parseResourceAmount } from "../../utils/projectResources.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import Button from "../ui/Button.tsx";
import TextField from "../ui/TextField.tsx";

type ProjectResourcesTabProps = {
  project: Project;
  values: string[];
  dirty: boolean;
  conflict: boolean;
  saving: boolean;
  onReset: () => void;
  onValueChange: (index: number, value: string) => void;
  onSave: () => void;
};

const resourceLabels = [
  "Giờ dự kiến",
  "Giờ thực tế",
  "Ngân sách dự kiến (VND)",
  "Đã dùng (VND)",
];
const numberFormat = new Intl.NumberFormat("vi-VN");

function ProjectResourcesTab({
  project,
  values,
  dirty,
  conflict,
  saving,
  onReset,
  onValueChange,
  onSave,
}: ProjectResourcesTabProps) {
  const editable = !project.archived && project.permissions.manageResources;
  const budgetBalance = project.plannedBudget - project.spentBudget;
  const hourBalance = project.plannedHours - project.actualHours;
  const amounts = values.map(parseResourceAmount);

  return (
    <>
      <View style={w.metricGrid}>
        <View style={w.metric}>
          <Text style={[w.metricNumber, w.resourceValue, budgetBalance < 0 && w.overdueMetric]}>{numberFormat.format(Math.abs(budgetBalance))} ₫</Text>
          <Text style={w.metricLabel}>{budgetBalance < 0 ? "Vượt ngân sách" : "Ngân sách còn lại"}</Text>
        </View>
        <View style={w.metric}>
          <Text style={[w.metricNumber, w.resourceValue, hourBalance < 0 && w.dueMetric]}>{numberFormat.format(Math.abs(hourBalance))} giờ</Text>
          <Text style={w.metricLabel}>{hourBalance < 0 ? "Vượt giờ dự kiến" : "Giờ còn lại theo kế hoạch"}</Text>
        </View>
      </View>
      <View style={styles.sectionCard}>
        <Text accessibilityRole="header" style={styles.heading}>Nguồn lực và ngân sách</Text>
        {resourceLabels.map((label, index) => (
          <View key={label} style={w.resourceField}>
            <Text style={styles.fieldLabel}>{label}</Text>
            <TextField
              value={values[index] || ""}
              onChangeText={(value) => onValueChange(index, value)}
              label={label}
              placeholder="0"
              editable={editable && !saving}
              inputMode="decimal"
            />
            {editable && amounts[index] === null && (
              <Text accessibilityLiveRegion="polite" style={w.resourceError}>Nhập một số từ 0 trở lên.</Text>
            )}
          </View>
        ))}
        {conflict && (
          <Text accessibilityLiveRegion="polite" style={w.resourceError}>Số liệu trên máy chủ đã thay đổi. Xem số liệu mới trước khi chỉnh tiếp.</Text>
        )}
        {editable && (
          <View style={w.actionRow}>
            <Button icon="save" label={saving ? "Đang lưu…" : "Lưu nguồn lực"} onPress={onSave}
              disabled={!dirty || conflict || saving || amounts.some((amount) => amount === null)} />
            {(dirty || conflict) && <Button label={conflict ? "Dùng số liệu mới" : "Hủy thay đổi"} onPress={onReset} disabled={saving} secondary />}
          </View>
        )}
      </View>
    </>
  );
}

export default memo(ProjectResourcesTab);
