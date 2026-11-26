import { Text, View } from "react-native";
import { taskStatusLabels } from "../../domain/projectPolicy.ts";
import { styles } from "../../styles/app.ts";

type Props = {
  status: keyof typeof taskStatusLabels;
  showCurrentLabel?: boolean;
};

export default function TaskStatusBadge({ status, showCurrentLabel = false }: Props) {
  return (
    <View
      style={[
        styles.taskStatusBadge,
        status === "doing" && styles.taskStatusDoing,
        status === "done" && styles.taskStatusDone,
        status === "overdue" && styles.taskStatusOverdue,
      ]}
    >
      <Text
        style={[
          styles.taskStatusText,
          status === "doing" && styles.taskStatusDoingText,
          status === "done" && styles.taskStatusDoneText,
          status === "overdue" && styles.taskStatusOverdueText,
        ]}
      >
        {showCurrentLabel ? "Hiện tại · " : ""}
        {taskStatusLabels[status]}
      </Text>
    </View>
  );
}
