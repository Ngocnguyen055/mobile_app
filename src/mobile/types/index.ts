import type { CalendarEventKind } from "./api.ts";

export type FeedStatus = { ready: boolean; refreshing: boolean; failed: boolean };

export const initialFeedStatus: FeedStatus = { ready: false, refreshing: false, failed: false };

export type AuthMode = "login" | "register";

export type EventDraft = {
  requestId?: string;
  title: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  reminderOffsets: number[];
  projectId: string | null;
  note?: string;
  location?: string;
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

export const appViewLabels: Record<MainView, readonly [string, string]> = {
  calendar: ["Lịch của tôi", "My calendar"],
  myTasks: ["Việc của tôi", "My tasks"],
  projects: ["Dự án", "Projects"],
  project: ["Dự án", "Project"],
  messages: ["Tin nhắn", "Messages"],
  account: ["Cá nhân", "Account"],
  notifications: ["Thông báo", "Inbox"],
};

export type ProjectTab =
  | "overview"
  | "children"
  | "tasks"
  | "calendar"
  | "progress"
  | "chat"
  | "documents"
  | "discussion"
  | "activity"
  | "answers"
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
  documents: "Tài liệu",
  discussion: "Thảo luận",
  activity: "Nhật ký hoạt động",
  answers: "Hỏi về dự án",
  resources: "Nguồn lực",
  members: "Thành viên",
  management: "Quản lý",
};
