import { useUiCopy } from "../../services/language.ts";
import { Text, View } from "react-native";
import { taskStatusLabels } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";

type Props = {
  status: keyof typeof taskStatusLabels;
  showCurrentLabel?: boolean;
};

export default function TaskStatusBadge({ status, showCurrentLabel = false }: Props) {
  const uiCopy = useUiCopy();
  return (
    <View
      style={[
        styles.taskStatusBadge,
        (status === "doing" || status === "review" || status === "changes") && styles.taskStatusDoing,
        status === "done" && styles.taskStatusDone,
        status === "overdue" && styles.taskStatusOverdue,
      ]}
    >
      <Text
        style={[
          styles.taskStatusText,
          (status === "doing" || status === "review" || status === "changes") && styles.taskStatusDoingText,
          status === "done" && styles.taskStatusDoneText,
          status === "overdue" && styles.taskStatusOverdueText,
        ]}
      >
        {showCurrentLabel ? uiCopy("Hiện tại · ") : ""}
        {uiCopy(taskStatusLabels[status])}
      </Text>
    </View>
  );
}
