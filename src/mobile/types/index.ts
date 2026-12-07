import type { CalendarEventKind } from "./api.ts";

export type FeedStatus = { ready: boolean; refreshing: boolean; failed: boolean };

export const initialFeedStatus: FeedStatus = { ready: false, refreshing: false, failed: false };

export type AuthMode = "login" | "register";

export type EventDraft = {
  title: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  reminderOffsets: number[];
  projectId: string | null;
  note?: string;
  kind?: CalendarEventKind;
};

export type MainView =
  | "calendar"
  | "myTasks"
  | "projects"
  | "project"
  | "messages"
  | "account"
  | "notifications";

export type ProjectTab =
  | "overview"
  | "children"
  | "tasks"
  | "calendar"
  | "progress"
  | "chat"
  | "discussion"
  | "resources"
  | "members"
  | "management";

export const projectTabLabels: Record<ProjectTab, string> = {
  overview: "Tổng quan",
  children: "Dự án con",
  tasks: "Công việc",
  calendar: "Lịch",
  progress: "Tiến độ",
  chat: "Trao đổi",
  discussion: "Thảo luận",
  resources: "Nguồn lực",
  members: "Thành viên",
  management: "Quản lý",
};
