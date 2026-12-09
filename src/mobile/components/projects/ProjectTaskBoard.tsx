import { useUiCopy } from "../../services/language.ts";
import { useRef, useState } from "react";
import { taskWorkflowStatuses } from "../../../shared/taskDependencyProgress.ts";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { idOf, taskStatusLabels } from "../../domain/projectPolicy.ts";
import { workStyles as w } from "../../styles/projectWork.ts";
import { colors, tones } from "../../styles/theme.ts";
import type { Project, Task, User } from "../../types/api.ts";
import { compareTasksForDisplay } from "../../utils/taskGroups.ts";
import TaskCard from "../tasks/TaskCard.tsx";
import Icon from "../ui/Icon.tsx";

const laneAppearance = {
  todo: { tone: tones.ochre, icon: "circle" },
  doing: { tone: tones.plum, icon: "clock" },
  review: { tone: tones.leaf, icon: "check-square" },
  changes: { tone: tones.clay, icon: "edit-3" },
  done: { tone: tones.leaf, icon: "check-circle" },
} as const;
const gap = 10;
const ignoreLayout = () => undefined;

type Props = {
  tasks: Task[];
  tasksById: ReadonlyMap<string, Task>;
  project: Project;
  members: User[];
  currentUserId: string;
  onChangeStatus: (task: Task, status: Task["status"], note?: string) => void;
  onEditTask: (task: Task) => void;
  onOpenRelatedTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
};

export default function ProjectTaskBoard({
  tasks, tasksById, project, members, currentUserId, onChangeStatus, onEditTask, onOpenRelatedTask, onDeleteTask,
}: Props) {
  const uiCopy = useUiCopy();
  const viewport = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const [selected, setSelected] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const width = measuredWidth || Math.max(1, viewport.width - 32);
  const statuses = taskWorkflowStatuses.filter((status) => project.reviewRequired ||
    (status !== "review" && status !== "changes") || tasks.some((task) => task.status === status));
  const wide = width >= statuses.length * 212;
  const columnWidth = wide ? (width - gap * (statuses.length - 1)) / statuses.length : Math.max(1, width - 18);
  const stride = columnWidth + gap;
  const maxOffset = Math.max(0, stride * (statuses.length - 1) + columnWidth - width);
  const offsetFor = (index: number) => Math.min(index * stride, maxOffset);
  const names = new Map(members.map((member) => [idOf(member), member.name]));
  const ordered = [...tasks].sort(compareTasksForDisplay);
  const lanes = statuses.map((status) => ({ status, tasks: ordered.filter((task) => task.status === status) }));
  const columns = lanes.map(({ status, tasks: rows }) => (
    <View key={status} style={[w.lane, { width: columnWidth }]}>
      <View style={[w.laneHeader, { backgroundColor: laneAppearance[status].tone.paper }]}>
        <Icon name={laneAppearance[status].icon} color={laneAppearance[status].tone.ink} size={17} />
        <Text style={w.laneTitle}>{uiCopy(taskStatusLabels[status])}</Text>
        <Text style={w.columnCount}>{rows.length}</Text>
      </View>
      {!rows.length && <Text style={w.laneEmpty}>{uiCopy("Chưa có công việc")}</Text>}
      {rows.map((task) => (
        <TaskCard
          key={task._id}
          task={task}
          tasksById={tasksById}
          project={project}
          currentUserId={currentUserId}
          assigneeLabel={names.get(idOf(task.assignee)) ||
            (typeof task.assignee === "object" ? task.assignee?.name : "") ||
            (idOf(task.assignee) ? uiCopy("Thành viên") : uiCopy("Chưa phân công"))}
          focused={false}
          onLayout={ignoreLayout}
          onChangeStatus={onChangeStatus}
          onEdit={onEditTask}
          onOpenRelatedTask={onOpenRelatedTask}
          onDelete={onDeleteTask}
        />
      ))}
    </View>
  ));

  return (
    <View style={w.boardFrame} onLayout={(event) => setMeasuredWidth(event.nativeEvent.layout.width)}>
      {wide ? <View style={w.columns}>{columns}</View> : (
        <>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={w.columnSelector}>
            {lanes.map(({ status, tasks: rows }, index) => (
              <Pressable
                key={status}
                accessibilityRole="tab"
                accessibilityState={{ selected: index === selected }}
                accessibilityLabel={uiCopy("{0}, {1} công việc", uiCopy(taskStatusLabels[status]), rows.length)}
                onPress={() => {
                  setSelected(index);
                  scroll.current?.scrollTo({ x: offsetFor(index), animated: true });
                }}
                style={[w.columnChip, index === selected && { borderColor: laneAppearance[status].tone.ink, backgroundColor: laneAppearance[status].tone.paper }]}
              >
                <Icon name={laneAppearance[status].icon} size={13} color={index === selected ? laneAppearance[status].tone.ink : colors.textSoft} />
                <Text numberOfLines={1} style={w.columnChipText}>{uiCopy(taskStatusLabels[status])}</Text>
                <Text style={w.columnCount}>{rows.length}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView
            horizontal
            nestedScrollEnabled
            ref={scroll}
            contentContainerStyle={w.columns}
            style={w.horizontalBoard}
            snapToOffsets={statuses.map((_, index) => offsetFor(index))}
            decelerationRate="fast"
            onMomentumScrollEnd={({ nativeEvent }) => {
              setSelected(Math.max(0, Math.min(statuses.length - 1, Math.round(nativeEvent.contentOffset.x / stride))));
            }}
          >
            {columns}
          </ScrollView>
        </>
      )}
    </View>
  );
}
