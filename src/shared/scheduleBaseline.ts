type BaselineWindow = { startsAt?: string | null; dueAt?: string | null };
type BaselineTask = BaselineWindow & { taskId: string; title: string };
export type ScheduleBaseline = { capturedAt: string; capturedBy: string; tasks: BaselineTask[] };

const time = (value?: string | null) => value ? Date.parse(value) : null;

function latestDue(tasks: Iterable<BaselineWindow>) {
  let finish: number | null = null;
  for (const task of tasks) {
    const due = time(task.dueAt);
    if (due !== null && (finish === null || due > finish)) finish = due;
  }
  return finish;
}

export function compareScheduleBaseline(baseline: ScheduleBaseline, current: ReadonlyMap<string, BaselineWindow>) {
  const byTask = new Map(baseline.tasks.map((task) => [task.taskId, task]));
  const removed = baseline.tasks.filter((task) => !current.has(task.taskId));
  let added = 0;
  let changed = 0;
  for (const [id, task] of current) {
    const original = byTask.get(id);
    if (!original) added += 1;
    else if (time(task.startsAt) !== time(original.startsAt) || time(task.dueAt) !== time(original.dueAt)) changed += 1;
  }
  return { byTask, removed, added, changed, finishBefore: latestDue(baseline.tasks), finishNow: latestDue(current.values()) };
}
