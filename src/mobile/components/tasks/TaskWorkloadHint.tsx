import { useUiCopy } from "../../services/language.ts";
import { Text, View } from "react-native";
import { emptyWorkload, lastWorkloadWeek, maxTaskEstimateMinutes, summarizeWorkload } from "../../../shared/projectWorkload.ts";
import { formatHours, formatWorkloadDate, parseHours } from "../../domain/workload.ts";
import { styles } from "../../styles/app.ts";
import type { Project, Task } from "../../types/api.ts";

export default function TaskWorkloadHint({ assigneeId, startsAt, dueAt, estimate, editTask, tasks, project }: {
  assigneeId: string;
  startsAt?: Date;
  dueAt?: Date;
  estimate: string;
  editTask: Task | null;
  tasks: ReadonlyMap<string, Task>;
  project: Project;
}) {
  const uiCopy = useUiCopy();
  if (!assigneeId || editTask?.status === "done") return null;
  const window = { startsAt: startsAt?.toISOString(), dueAt: dueAt?.toISOString() };
  const week = lastWorkloadWeek(window);
  if (week === null) return null;

  let estimatedMinutes: number | null;
  try {
    estimatedMinutes = parseHours(estimate, maxTaskEstimateMinutes, uiCopy("Thời lượng ước tính"));
  } catch {
    return null;
  }
  const entries = [...tasks.values()].filter((task) => task._id !== editTask?._id);
  const draft = { ...window, status: "todo" as const, assignee: assigneeId, estimatedMinutes };
  const total = summarizeWorkload([...entries, draft], week).get(assigneeId) ?? emptyWorkload;
  const capacity = project.workloadCapacity?.[assigneeId];
  const excess = capacity === undefined ? 0 : Math.max(total.minutes - capacity, 0);
  return <View style={styles.emptyCard}>
    <Text style={styles.strong}>{uiCopy("Tải tuần") + " "}{formatWorkloadDate(week)}</Text>
    <Text accessibilityLiveRegion="polite" style={excess ? styles.error : styles.muted}>
      {formatHours(total.minutes)}{capacity === undefined ? uiCopy(" đã ước tính · chưa đặt giới hạn") : ` / ${formatHours(capacity)}`}
      {excess ? uiCopy(" · Vượt {0}", formatHours(excess)) : ""}
    </Text>
    {!!total.unestimated && <Text style={styles.muted}>{total.unestimated} {uiCopy("việc trong tuần chưa có ước tính.")}</Text>}
  </View>;
}
