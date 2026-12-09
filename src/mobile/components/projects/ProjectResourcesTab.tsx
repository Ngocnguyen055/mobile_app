import { useUiCopy } from "../../services/language.ts";
import { memo } from "react";
import { Text, View } from "react-native";

import type { Project } from "../../services/api.ts";
import { styles } from "../../styles/app.ts";
import { parseResourceAmount } from "../../utils/projectResources.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import Button from "../ui/Button.tsx";
import { CardGrid, MetricCard } from "../ui/Dashboard.tsx";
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
  const uiCopy = useUiCopy();
  const editable = !project.archived && project.permissions.manageResources;
  const budgetBalance = project.plannedBudget - project.spentBudget;
  const hourBalance = project.plannedHours - project.actualHours;
  const amounts = values.map(parseResourceAmount);

  return (
    <>
      <CardGrid columns={2}>
        <MetricCard label={budgetBalance < 0 ? uiCopy("Vượt ngân sách") : uiCopy("Ngân sách còn lại")}
          value={`${numberFormat.format(Math.abs(budgetBalance))} ₫`} icon="trending-up" tone={budgetBalance < 0 ? "clay" : "leaf"}
          progress={project.plannedBudget > 0 ? Math.round(project.spentBudget / project.plannedBudget * 100) : undefined} />
        <MetricCard label={hourBalance < 0 ? uiCopy("Vượt giờ dự kiến") : uiCopy("Giờ còn lại theo kế hoạch")}
          value={uiCopy("{0} giờ", numberFormat.format(Math.abs(hourBalance)))} icon="clock" tone={hourBalance < 0 ? "clay" : "plum"}
          progress={project.plannedHours > 0 ? Math.round(project.actualHours / project.plannedHours * 100) : undefined} />
      </CardGrid>
      <View style={styles.sectionCard}>
        <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Nguồn lực và ngân sách")}</Text>
        <CardGrid columns={2} mobileColumns={1}>{resourceLabels.map((label, index) => (
          <View key={label} style={w.resourceField}>
            <Text style={styles.fieldLabel}>{uiCopy(label)}</Text>
            <TextField
              value={values[index] || ""}
              onChangeText={(value) => onValueChange(index, value)}
              label={uiCopy(label)}
              placeholder="0"
              editable={editable && !saving}
              inputMode="decimal"
            />
            {editable && amounts[index] === null && (
              <Text accessibilityLiveRegion="polite" style={w.resourceError}>{uiCopy("Nhập một số từ 0 trở lên.")}</Text>
            )}
          </View>
        ))}</CardGrid>
        {conflict && (
          <Text accessibilityLiveRegion="polite" style={w.resourceError}>{uiCopy("Số liệu trên máy chủ đã thay đổi. Xem số liệu mới trước khi chỉnh tiếp.")}</Text>
        )}
        {editable && (
          <View style={w.actionRow}>
            <Button icon="save" label={saving ? uiCopy("Đang lưu…") : uiCopy("Lưu nguồn lực")} onPress={onSave}
              disabled={!dirty || conflict || saving || amounts.some((amount) => amount === null)} />
            {(dirty || conflict) && <Button label={conflict ? uiCopy("Dùng số liệu mới") : uiCopy("Hủy thay đổi")} onPress={onReset} disabled={saving} secondary />}
          </View>
        )}
      </View>
    </>
  );
}

export default memo(ProjectResourcesTab);
