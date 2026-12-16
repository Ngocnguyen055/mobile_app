import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { InboxNotification } from "../src/mobile/types/api.ts";

// A tiny stand-in for React: keeps hook state between "renders" so the hook
// can be driven without a device or a renderer.
const react = vi.hoisted(() => ({
  slots: [] as unknown[],
  index: 0,
  effects: [] as (() => void | (() => void))[],
  cleanups: [] as (() => void)[],
}));
const api = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  readNotification: vi.fn(),
  readAllNotifications: vi.fn(),
}));
const appState = vi.hoisted(() => ({
  currentState: "active",
  addEventListener: vi.fn((_name: string, _fn: (state: string) => void) => ({ remove: vi.fn() })),
}));

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = react.index++;
    if (!(slot in react.slots)) react.slots[slot] = initial;
    return [react.slots[slot], (value: unknown) => { react.slots[slot] = value; }];
  },
  useRef: (initial: unknown) => {
    const slot = react.index++;
    if (!(slot in react.slots)) react.slots[slot] = { current: initial };
    return react.slots[slot];
  },
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
    // The hook only uses a mount effect; run it on the first render.
    if (deps?.length === 0 && !react.effects.includes(effect) && react.effects.length === 0) react.effects.push(effect);
  },
}));
vi.mock("react-native", () => ({ AppState: appState }));
vi.mock("../src/mobile/services/api.ts", () => api);

import { useNotificationInbox } from "../src/mobile/hooks/useNotificationInbox.ts";

const notification = (id: string, readAt: string | null = null): InboxNotification => ({
  _id: id,
  type: "task_assigned",
  title: `Thông báo ${id}`,
  body: "",
  project: { _id: "p1", name: "Dự án", kind: "independent", parentProject: null } as never,
  actor: null,
  readAt,
  createdAt: "2026-12-10T05:00:00.000Z",
});

/** Renders the hook; call `render()` again to read the latest state. */
function mount() {
  const options = { onOpen: vi.fn(async () => undefined), onError: vi.fn(), onUnreadChange: vi.fn() };
  const render = () => { react.index = 0; return useNotificationInbox(options); };
  const first = render();
  for (const effect of react.effects) {
    const cleanup = effect();
    if (cleanup) react.cleanups.push(cleanup);
  }
  return { options, render, first };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  react.slots = []; react.effects = []; react.cleanups = [];
  appState.currentState = "active";
  api.getNotifications.mockReset();
  api.readNotification.mockReset().mockResolvedValue(undefined);
  api.readAllNotifications.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  react.cleanups.forEach((cleanup) => cleanup());
  vi.useRealTimers();
});

describe("notification inbox", () => {
  it("refreshes on return to foreground without starting overlapping polls", async () => {
    api.getNotifications.mockResolvedValueOnce([]).mockResolvedValueOnce([notification("returned")]);
    const { render } = mount();
    await flush();
    const state = appState.addEventListener.mock.calls.at(-1)![1];
    state("background");
    expect(api.getNotifications).toHaveBeenCalledTimes(1);
    state("active");
    vi.advanceTimersByTime(15_000);
    await flush();
    expect(api.getNotifications).toHaveBeenCalledTimes(2);
    expect(render().items[0]._id).toBe("returned");
  });
  it("shows the spinner until the first load finishes", async () => {
    api.getNotifications.mockResolvedValue([notification("a"), notification("b", "2026-12-09T00:00:00.000Z")]);
    const { first, render, options } = mount();
    expect(first.busy).toBe(true);
    expect(first.loaded).toBe(false);

    await flush();
    const inbox = render();
    expect(inbox.busy).toBe(false);
    expect(inbox.loaded).toBe(true);
    expect(inbox.items).toHaveLength(2);
    expect(inbox.unreadItems.map((item) => item._id)).toEqual(["a"]);
    expect(options.onUnreadChange).toHaveBeenLastCalledWith(true);
  });

  it("reports a failed first load and stops the spinner", async () => {
    api.getNotifications.mockRejectedValue(new Error("Mất kết nối"));
    const { render, options } = mount();
    await flush();
    expect(options.onError).toHaveBeenCalledWith("Mất kết nối");
    expect(render().busy).toBe(false);
    expect(render().loaded).toBe(false);
  });

  it("checks for new notifications every 15 seconds while the app is open", async () => {
    api.getNotifications.mockResolvedValue([]);
    mount();
    await flush();
    expect(api.getNotifications).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(15_000);
    expect(api.getNotifications).toHaveBeenCalledTimes(2);

    appState.currentState = "background";
    vi.advanceTimersByTime(15_000);
    expect(api.getNotifications).toHaveBeenCalledTimes(2);
  });

  it("stops polling when the screen closes", async () => {
    api.getNotifications.mockResolvedValue([]);
    mount();
    await flush();
    react.cleanups.forEach((cleanup) => cleanup());
    react.cleanups = [];
    vi.advanceTimersByTime(60_000);
    expect(api.getNotifications).toHaveBeenCalledTimes(1);
  });

  it("marks an unread notification read, then opens its project", async () => {
    api.getNotifications.mockResolvedValue([notification("a")]);
    const { render, options } = mount();
    await flush();

    await render().open(render().items[0]!);
    expect(api.readNotification).toHaveBeenCalledWith("a");
    expect(options.onOpen).toHaveBeenCalledOnce();
    expect(render().unreadItems).toEqual([]);
    expect(options.onUnreadChange).toHaveBeenLastCalledWith(false);
  });

  it("does not call the server again for a notification already read", async () => {
    api.getNotifications.mockResolvedValue([notification("a", "2026-12-09T00:00:00.000Z")]);
    const { render, options } = mount();
    await flush();

    await render().open(render().items[0]!);
    expect(api.readNotification).not.toHaveBeenCalled();
    expect(options.onOpen).toHaveBeenCalledOnce();
  });

  it("marks everything read at once", async () => {
    api.getNotifications.mockResolvedValue([notification("a"), notification("b")]);
    const { render } = mount();
    await flush();

    await render().markAllRead();
    expect(api.readAllNotifications).toHaveBeenCalledOnce();
    expect(render().unreadItems).toEqual([]);
  });

  it("reports a failed action instead of throwing", async () => {
    api.getNotifications.mockResolvedValue([notification("a")]);
    api.readAllNotifications.mockRejectedValue(new Error("Máy chủ lỗi"));
    const { render, options } = mount();
    await flush();

    await expect(render().markAllRead()).resolves.toBeUndefined();
    expect(options.onError).toHaveBeenCalledWith("Máy chủ lỗi");
    expect(render().busy).toBe(false);
  });

  it("ignores a second action while one is still running", async () => {
    api.getNotifications.mockResolvedValue([notification("a")]);
    const { render } = mount();
    await flush();

    let finish!: () => void;
    api.readAllNotifications.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    const inbox = render();
    const first = inbox.markAllRead();
    const second = render().refresh();
    await second;
    expect(api.getNotifications).toHaveBeenCalledTimes(1);

    finish();
    await first;
    expect(api.readAllNotifications).toHaveBeenCalledOnce();
  });

  it("does not let an older, slower load overwrite newer data", async () => {
    let slowReply!: (items: InboxNotification[]) => void;
    api.getNotifications
      .mockReturnValueOnce(new Promise((resolve) => { slowReply = resolve; }))
      .mockResolvedValueOnce([notification("new")]);
    const { render } = mount();

    vi.advanceTimersByTime(15_000);
    await flush();
    expect(render().items.map((item) => item._id)).toEqual(["new"]);

    slowReply([notification("old")]);
    await flush();
    expect(render().items.map((item) => item._id)).toEqual(["new"]);
  });
});
