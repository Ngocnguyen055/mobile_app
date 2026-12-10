import { afterEach, describe, expect, it } from "vitest";

import {
  isUnread,
  markAllNotificationsRead,
  markNotificationRead,
  notificationDisplayTitle,
  notificationProjectContext,
  notificationTaskStatus,
  notificationVisual,
} from "../src/mobile/domain/notifications.ts";
import { setUiLanguage } from "../src/mobile/services/language.ts";
import type { InboxNotification } from "../src/mobile/types/api.ts";

type Project = NonNullable<InboxNotification["project"]>;
const project = (overrides: Partial<Project> = {}) =>
  ({ _id: "p1", name: "Bài tập lớn", kind: "independent", parentProject: null, ...overrides }) as Project;

const notification = (overrides: Partial<InboxNotification> = {}): InboxNotification => ({
  _id: "n1",
  type: "task_assigned",
  title: "Bạn được giao task: Viết báo cáo",
  body: "",
  project: project(),
  actor: null,
  readAt: null,
  createdAt: "2026-12-10T05:00:00.000Z",
  ...overrides,
});

afterEach(() => setUiLanguage("vi"));

describe("notification icon", () => {
  it("uses a specific icon for each known type", () => {
    expect(notificationVisual("project_member_added")).toEqual({ icon: "user-plus", tone: "member" });
    expect(notificationVisual("project_member_left")).toEqual({ icon: "user-minus", tone: "member" });
    expect(notificationVisual("manager_appointed")).toEqual({ icon: "star", tone: "member" });
    expect(notificationVisual("task_assigned")).toEqual({ icon: "check-square", tone: "task" });
    expect(notificationVisual("task_rescheduled")).toEqual({ icon: "calendar", tone: "task" });
  });

  it("shows task and project deadlines with the same clock", () => {
    expect(notificationVisual("task_deadline")).toEqual(notificationVisual("project_deadline"));
    expect(notificationVisual("task_deadline").tone).toBe("deadline");
  });

  it("groups unknown types by name", () => {
    expect(notificationVisual("discussion_reply").tone).toBe("discussion");
    expect(notificationVisual("post_comment").tone).toBe("discussion");
    expect(notificationVisual("project_archived")).toEqual({ icon: "folder", tone: "project" });
    expect(notificationVisual("something_new")).toEqual({ icon: "bell", tone: "default" });
  });
});

describe("notification project badge", () => {
  it("labels a subproject and names its parent", () => {
    expect(notificationProjectContext(project({ parentProject: { _id: "p0", name: "Dự án tổng A" } as never })))
      .toEqual({ label: "Dự án con", tone: "child", parentName: "Dự án tổng A" });
  });

  it("leaves the parent name empty when only its id is known", () => {
    expect(notificationProjectContext(project({ parentProject: "p0" as never })).parentName).toBe("");
  });

  it("labels program and independent projects", () => {
    expect(notificationProjectContext(project({ kind: "hierarchical" })).tone).toBe("parent");
    expect(notificationProjectContext(project({ kind: "hierarchical" })).label).toBe("Dự án tổng");
    expect(notificationProjectContext(project()).tone).toBe("independent");
  });

  it("falls back to a plain label when the project is gone", () => {
    expect(notificationProjectContext(null)).toEqual({ label: "Dự án", tone: "default", parentName: "" });
  });
});

describe("notification title", () => {
  it("keeps the server title for most notifications", () => {
    const item = notification();
    expect(notificationDisplayTitle(item, notificationProjectContext(item.project))).toBe(item.title);
  });

  it("names the project kind when you are added to a project", () => {
    const item = notification({ type: "project_member_added", project: project({ kind: "hierarchical", name: "Đồ án" }) });
    expect(notificationDisplayTitle(item, notificationProjectContext(item.project))).toBe("Bạn được thêm vào dự án tổng Đồ án");
  });

  it("translates the rebuilt title in English", () => {
    setUiLanguage("en");
    const item = notification({ type: "project_member_added" });
    expect(notificationDisplayTitle(item, notificationProjectContext(item.project))).not.toContain("Bạn được thêm");
  });
});

describe("notification task status", () => {
  it("shows a status only for task updates and prefers the status at that time", () => {
    expect(notificationTaskStatus(notification({ type: "task_updated", taskStatus: "review", currentTaskStatus: "done" }))).toBe("review");
    expect(notificationTaskStatus(notification({ type: "task_updated", currentTaskStatus: "done" }))).toBe("done");
    expect(notificationTaskStatus(notification({ type: "task_assigned", taskStatus: "review" }))).toBeUndefined();
  });
});

describe("notification read state", () => {
  const readAt = "2026-12-10T06:00:00.000Z";
  const items = [
    notification({ _id: "a" }),
    notification({ _id: "b", readAt: "2026-12-09T00:00:00.000Z" }),
    notification({ _id: "c" }),
  ];

  it("marks only the opened notification read", () => {
    const next = markNotificationRead(items, "a", readAt);
    expect(next.map((item) => item.readAt)).toEqual([readAt, "2026-12-09T00:00:00.000Z", null]);
    expect(items[0]!.readAt).toBeNull();
  });

  it("marks every unread notification and keeps earlier read times", () => {
    const next = markAllNotificationsRead(items, readAt);
    expect(next.map((item) => item.readAt)).toEqual([readAt, "2026-12-09T00:00:00.000Z", readAt]);
    expect(next.some(isUnread)).toBe(false);
  });
});
