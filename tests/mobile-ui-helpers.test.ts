import { describe, expect, it, vi } from "vitest";

import { focusedFieldScrollOffset, remainingKeyboardInset } from "../frontend/domain/keyboardLayout.ts";
import { pullRefreshAction, type PullSources } from "../frontend/hooks/usePullToRefresh.ts";
import type { ChatContact } from "../frontend/types/api.ts";
import { formatWeekdayDate } from "../frontend/utils/calendar.ts";
import { matchesMyTaskFilter, taskFilterCounts, taskProjectSource } from "../frontend/utils/myTasks.ts";

describe("Android keyboard overlap", () => {
  it.each([
    ["keyboard covers the app", 280, 740, 740, 280],
    ["Android resizes the whole keyboard height", 280, 740, 460, 0],
    ["Android resizes only part of the keyboard height", 280, 740, 610, 150],
    ["the keyboard has closed", 0, 740, 460, 0],
  ] as const)("%s", (_scenario, keyboardHeight, restingHeight, currentHeight, expected) => {
    expect(remainingKeyboardInset(keyboardHeight, restingHeight, currentHeight)).toBe(expected);
  });
});

describe("Focused form field after keyboard resize", () => {
  it.each([
    ["already visible", 80, 300, 160, 48, 80],
    ["below viewport", 0, 240, 350, 48, 170],
    ["above viewport", 160, 240, 100, 48, 88],
    ["tall multiline field", 0, 180, 260, 250, 260],
  ] as const)("%s", (_name, offset, height, top, fieldHeight, expected) => {
    expect(focusedFieldScrollOffset(offset, height, top, fieldHeight)).toBe(expected);
  });
});

describe("calendar weekday heading", () => {
  it("names the Vietnamese weekday before the date", () => {
    expect(formatWeekdayDate("2026-12-17T05:00:00.000Z")).toBe("Thứ Năm, 17/12/2026");
    expect(formatWeekdayDate("2026-12-14T05:00:00.000Z")).toBe("Thứ Hai, 14/12/2026");
  });

  it("calls Sunday Chủ nhật rather than a numbered day", () => {
    expect(formatWeekdayDate("2026-12-20T05:00:00.000Z")).toBe("Chủ nhật, 20/12/2026");
  });

  it("uses English weekday names when the app is in English", () => {
    expect(formatWeekdayDate("2026-12-17T05:00:00.000Z", "en")).toBe("Thursday, 17/12/2026");
    expect(formatWeekdayDate("2026-12-20T05:00:00.000Z", "en")).toBe("Sunday, 20/12/2026");
  });

  it("follows the Vietnam calendar day near midnight UTC", () => {
    // 18:30 UTC on Thursday is already 01:30 on Friday in Vietnam.
    expect(formatWeekdayDate("2026-12-17T18:30:00.000Z")).toBe("Thứ Sáu, 18/12/2026");
  });

  it("handles a year boundary and a leap day", () => {
    expect(formatWeekdayDate("2026-12-31T16:59:00.000Z")).toBe("Thứ Năm, 31/12/2026");
    expect(formatWeekdayDate("2026-12-31T17:00:00.000Z")).toBe("Thứ Sáu, 01/01/2027");
    expect(formatWeekdayDate("2028-02-29T05:00:00.000Z")).toBe("Thứ Ba, 29/02/2028");
  });
});

describe("My tasks filter counts", () => {
  const now = Date.parse("2026-12-10T05:00:00.000Z");
  const past = "2026-12-01T05:00:00.000Z";
  const future = "2026-12-20T05:00:00.000Z";

  it("counts every filter chip from one task list", () => {
    expect(taskFilterCounts([
      { status: "todo", dueAt: future, priority: "high" },
      { status: "doing", dueAt: past },
      { status: "todo", dueAt: null },
      { status: "review", dueAt: future },
      { status: "changes", dueAt: future, priority: "high" },
      { status: "done", dueAt: past, priority: "urgent" },
    ], now)).toEqual({ all: 6, open: 5, todo: 2, doing: 1, review: 1, changes: 1, done: 1, late: 1, important: 2 });
  });

  it("does not count finished work as late even after its deadline", () => {
    expect(taskFilterCounts([{ status: "done", dueAt: past }], now).late).toBe(0);
  });

  it("filters by workflow status independently of overdue", () => {
    const task = { status: "doing", dueAt: past } as const;
    expect(matchesMyTaskFilter(task, "doing", now)).toBe(true);
    expect(matchesMyTaskFilter(task, "late", now)).toBe(true);
    expect(matchesMyTaskFilter(task, "todo", now)).toBe(false);
    expect(matchesMyTaskFilter(task, "done", now)).toBe(false);
  });

  it("returns zeros for an empty list", () => {
    expect(taskFilterCounts([], now)).toEqual({
      all: 0, open: 0, todo: 0, doing: 0, review: 0, changes: 0, done: 0, late: 0, important: 0,
    });
  });
});

describe("My tasks project sources", () => {
  const project = { _id: "project-1", name: "Design" };
  const parent = { _id: "parent-1", name: "Launch program" };

  it("distinguishes identically named standalone and child projects", () => {
    expect(taskProjectSource({ ...project, kind: "independent", archived: true }))
      .toMatchObject({ kind: "standalone", name: "Design", archived: true });
    expect(taskProjectSource({ ...project, kind: "hierarchical", parentProject: parent }))
      .toMatchObject({ kind: "child", name: "Design", groupName: "Launch program" });
  });

  it("uses truthful labels for older responses and tasks directly on a group", () => {
    expect(taskProjectSource(project)?.kind).toBe("project");
    expect(taskProjectSource({ ...project, parentProject: parent._id })?.kind).toBe("child");
    expect(taskProjectSource({ ...project, kind: "hierarchical", parentProject: null })?.kind).toBe("group");
    expect(taskProjectSource(project._id)).toBeUndefined();
  });
});

describe("pull-to-refresh action", () => {
  const contact = { id: "user-2", name: "Bình", email: "binh@example.test" } as ChatContact;
  const setup = (overrides: Partial<PullSources> = {}) => {
    const sources: PullSources = {
      mainView: "calendar",
      chatSection: "direct",
      directContact: null,
      reloadCalendar: vi.fn(async () => "calendar"),
      reloadProjects: vi.fn(async () => "projects"),
      chat: {
        openDirectConversation: vi.fn(async () => undefined),
        loadDirectConversations: vi.fn(async () => undefined),
      },
      runAction: vi.fn((action: () => Promise<unknown>) => { void action().catch(() => undefined); }),
      ...overrides,
    };
    return sources;
  };

  it("reloads the calendar and project list with their own refresh", () => {
    const sources = setup();
    expect(pullRefreshAction(sources, () => null)).toBe(sources.reloadCalendar);
    expect(pullRefreshAction({ ...sources, mainView: "projects" }, () => null)).toBe(sources.reloadProjects);
  });

  it("offers no pull refresh on screens without a refresh button", () => {
    const sources = setup();
    expect(pullRefreshAction({ ...sources, mainView: "account" }, () => null)).toBeNull();
    expect(pullRefreshAction({ ...sources, mainView: "project" }, () => null)).toBeNull();
  });

  it("runs the reload a self-loading screen registered", async () => {
    const registered = vi.fn(async () => "tasks");
    const action = pullRefreshAction(setup({ mainView: "myTasks" }), () => registered);
    await expect(action?.()).resolves.toBe("tasks");
    expect(registered).toHaveBeenCalledOnce();
  });

  it("finishes quietly when the screen has not registered a reload yet", async () => {
    const action = pullRefreshAction(setup({ mainView: "notifications" }), () => null);
    await expect(action?.()).resolves.toBeUndefined();
  });

  it("reloads project channels on the project channel tab", () => {
    const sources = setup({ mainView: "messages", chatSection: "projects" });
    expect(pullRefreshAction(sources, () => null)).toBe(sources.reloadProjects);
  });

  it("reloads the conversation list through the app's error reporting", async () => {
    const sources = setup({ mainView: "messages" });
    await pullRefreshAction(sources, () => null)?.();
    expect(sources.runAction).toHaveBeenCalledOnce();
    expect(sources.chat.loadDirectConversations).toHaveBeenCalledOnce();
    expect(sources.chat.openDirectConversation).not.toHaveBeenCalled();
  });

  it("reopens the open conversation instead of the list", async () => {
    const sources = setup({ mainView: "messages", directContact: contact });
    await pullRefreshAction(sources, () => null)?.();
    expect(sources.chat.openDirectConversation).toHaveBeenCalledWith(contact);
    expect(sources.chat.loadDirectConversations).not.toHaveBeenCalled();
  });

  it("stops the spinner even when the chat reload fails", async () => {
    const sources = setup({
      mainView: "messages",
      chat: {
        openDirectConversation: vi.fn(async () => undefined),
        loadDirectConversations: vi.fn(async () => { throw new Error("offline"); }),
      },
    });
    await expect(pullRefreshAction(sources, () => null)?.()).resolves.toBeUndefined();
  });
});
