import type { Project } from "../types/api.ts";

export function projectResourceValues(project: Project) {
  return [project.plannedHours, project.actualHours, project.plannedBudget, project.spentBudget].map(String);
}

export function parseResourceAmount(value: string) {
  const text = value.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const amount = Number(text.replace(",", "."));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function sameResourceValues(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
