import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { idOf, taskStatusLabels } from "../../domain/projectPolicy.ts";
import { useUiCopy } from "../../services/language.ts";
import { colors, type } from "../../styles/theme.ts";
import type { Task, User } from "../../types/api.ts";
import { groupProjectTasksByStatus } from "../../utils/projectWork.ts";
import TaskCard from "../tasks/TaskCard.tsx";
import Icon from "../ui/Icon.tsx";

type Props = Omit<ComponentProps<typeof TaskCard>, "task" | "focused" | "onLayout"> & {
  tasks: readonly Task[];
  members: readonly User[];
};

const ignoreLayout = () => undefined;

export default function ProjectTaskList({ tasks, members, ...rowProps }: Props) {
  const uiCopy = useUiCopy();
  const [expanded, setExpanded] = useState<Partial<Record<Task["status"], boolean>>>({});
  const names = new Map(members.map((member) => [idOf(member), member.name]));

  return <View>
    {groupProjectTasksByStatus(tasks).map(({ status, tasks: rows }) => {
      const open = expanded[status] ?? status !== "done";
      const heading = uiCopy(taskStatusLabels[status]);
      return <View key={status} style={s.group}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
          accessibilityLabel={uiCopy("{0}, {1} công việc", heading, rows.length)}
          onPress={() => setExpanded((current) => ({ ...current, [status]: !open }))}
          style={({ pressed }) => [s.heading, pressed && s.pressed]}>
          <Icon name={open ? "chevron-down" : "chevron-right"} color={colors.text} size={20} />
          <Text style={[s.title, status === "doing" && s.inProgress]}>{heading}</Text>
          <Text style={s.count}>{rows.length}</Text>
        </Pressable>
        {open && rows.map((task) => {
          const assigneeId = idOf(task.assignee);
          const assignee = typeof task.assignee === "object" ? task.assignee?.name : undefined;
          return <TaskCard key={task._id} {...rowProps} task={task} focused={false} onLayout={ignoreLayout}
            assigneeLabel={names.get(assigneeId) || assignee || (assigneeId ? uiCopy("Thành viên") : undefined)} showAssigneeAvatar />;
        })}
      </View>;
    })}
  </View>;
}

const s = StyleSheet.create({
  group: { marginBottom: 12 },
  heading: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { ...type.group, color: colors.text, flexShrink: 1 },
  inProgress: { color: colors.primaryDark },
  count: { ...type.meta, color: colors.textSoft, minWidth: 24, paddingHorizontal: 6, textAlign: "center", backgroundColor: colors.surfaceMuted,
    borderRadius: 12, overflow: "hidden", fontVariant: ["tabular-nums"] },
  pressed: { backgroundColor: colors.surfaceMuted },
});
