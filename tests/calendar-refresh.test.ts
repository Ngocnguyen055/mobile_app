import { describe, expect, it, vi } from "vitest";
import { calendarRefreshQueue } from "../src/mobile/domain/calendarRefresh.ts";

describe("calendar refresh on Google status changes", () => {
  it("refreshes once more if Google is disconnected while the feed is loading", async () => {
    let complete!: () => void;
    const fetch = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
    const queue = calendarRefreshQueue(fetch);
    const first = queue.update("sync A");
    await queue.update("sync B");
    await queue.update("");
    expect(fetch).toHaveBeenCalledTimes(1);
    complete();
    await first;
    await queue.update("");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries a failed feed on the next check and stops on logout", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const queue = calendarRefreshQueue(fetch);
    await queue.update("sync");
    await queue.update("sync");
    queue.dispose();
    await queue.update("changed");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
