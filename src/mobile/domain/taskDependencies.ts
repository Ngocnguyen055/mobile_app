import { uiCopy } from "../services/language.ts";
import type { TaskDependency } from "../types/api.ts";

export type TaskDependencyDraft = Omit<TaskDependency, "lagMinutes"> & {
  lagMinutes: string;
};

export const dependencyChoices = {
  FS: { label: "Chờ việc kia xong mới bắt đầu", example: "Duyệt thiết kế xong rồi mới lập trình." },
  SS: { label: "Chờ việc kia bắt đầu rồi cùng làm", example: "Bắt đầu thu thập dữ liệu rồi mới chuẩn bị báo cáo." },
  FF: { label: "Chờ việc kia xong mới được hoàn thành", example: "Chỉ kết thúc bàn giao khi kiểm thử đã xong." },
  SF: { label: "Chờ việc kia bắt đầu mới được hoàn thành", example: "Ca cũ kết thúc sau khi ca mới bắt đầu." },
} satisfies Record<TaskDependency["type"], { label: string; example: string }>;

export function dependencyCondition(type: TaskDependency["type"], predecessorTitle: string) {
  const waitsTo = type[1] === "S" ? uiCopy("Bắt đầu") : uiCopy("Hoàn thành");
  const condition = type[0] === "F" ? "{0} sau khi “{1}” hoàn thành" : "{0} sau khi “{1}” bắt đầu";
  return uiCopy(condition, waitsTo, predecessorTitle);
}

export function formatDependencyLag(minutes: number) {
  return uiCopy("{0}{1} phút", minutes > 0 ? "+" : "−", Math.abs(minutes));
}

export function parseTaskDependencies(drafts: TaskDependencyDraft[]): TaskDependency[] {
  return drafts.map(({ lagMinutes, ...dependency }) => {
    const value = lagMinutes.trim().replace(/^−/, "-");
    const minutes = Number(value);
    if ((value && !/^[+-]?\d+$/.test(value)) || !Number.isSafeInteger(minutes))
      throw new Error(uiCopy("Độ lệch của quan hệ phụ thuộc phải là số nguyên phút."));
    return { ...dependency, lagMinutes: minutes };
  });
}
