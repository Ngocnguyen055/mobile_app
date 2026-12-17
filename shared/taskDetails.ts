export const taskPriorities = ["low", "normal", "high", "urgent"] as const;
export type TaskPriority = (typeof taskPriorities)[number];
export const defaultTaskPriority: TaskPriority = "normal";

export type TaskChecklistItem = { title: string; done: boolean };
export const maxTaskChecklistItems = 30;
export const maxTaskChecklistTitle = 120;

export function sameChecklistTitles(first: readonly TaskChecklistItem[], second: readonly TaskChecklistItem[]) {
  return first.length === second.length && first.every((item, index) => item.title === second[index].title);
}
