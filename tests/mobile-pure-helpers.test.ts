// The app resolves its own copy of livekit-client; build errors from that same copy.
import { ConnectionError, ConnectionErrorReason } from "../src/mobile/node_modules/livekit-client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({ getInfoAsync: vi.fn() }));
import * as FileSystem from "expo-file-system/legacy";

import { describeCallConnectionError, isCallTransportFailure } from "../src/mobile/domain/callFeedback.ts";
import { chatGroupForProject } from "../src/mobile/domain/projectChat.ts";
import { formatScheduleDuration } from "../src/mobile/domain/taskSchedule.ts";
import { formatHours, hoursInput, parseHours } from "../src/mobile/domain/workload.ts";
import type { Project } from "../src/mobile/types/api.ts";
import { selectedAttachmentValidationError } from "../src/mobile/utils/attachments.ts";
import { parseResourceAmount, projectResourceValues, sameResourceValues } from "../src/mobile/utils/projectResources.ts";
import { adjustableMemberPermissions, inheritedMemberPermissions, projectRoleLabels } from "../src/shared/memberPermissions.ts";

const project = (overrides: Partial<Project> = {}) => ({
  _id: "project-1",
  name: "Bài tập lớn",
  description: "",
  owner: "user-1",
  members: [],
  plannedHours: 40,
  actualHours: 12.5,
  plannedBudget: 1000000,
  spentBudget: 0,
  kind: "independent",
  parentProject: null,
  rootProject: "project-1",
  myRole: "OWNER",
  version: 3,
  archived: false,
  permissions: {},
  ...overrides,
}) as Project;

describe("project chat group", () => {
  it("has no channel before the project has a chat group", () => {
    expect(chatGroupForProject(project())).toBeNull();
  });

  it("builds the default channel with each member listed once", () => {
    const group = chatGroupForProject(project({
      chatGroupId: "group-1",
      members: ["user-1", { _id: "user-2", name: "Bình", email: "b@example.test" } as never, "user-2"],
    }));
    expect(group).toEqual({
      id: "group-1", name: "Chung", isDefault: true, ownerId: "user-1",
      members: ["user-1", "user-2"], version: 3, projectId: "project-1", archived: false,
    });
  });

  it("keeps the project's archived state", () => {
    expect(chatGroupForProject(project({ chatGroupId: "group-1", archived: true }))?.archived).toBe(true);
  });
});

describe("schedule duration", () => {
  it("joins days, hours and minutes and skips zero parts", () => {
    expect(formatScheduleDuration((1440 + 120 + 5) * 60_000)).toBe("1 ngày 2 giờ 5 phút");
    expect(formatScheduleDuration(3 * 60 * 60_000)).toBe("3 giờ");
    expect(formatScheduleDuration(2 * 1440 * 60_000)).toBe("2 ngày");
  });

  it("rounds partial minutes up and ignores the sign", () => {
    expect(formatScheduleDuration(61_000)).toBe("2 phút");
    expect(formatScheduleDuration(-90 * 60_000)).toBe("1 giờ 30 phút");
  });

  it("shows 0 phút for no difference", () => {
    expect(formatScheduleDuration(0)).toBe("0 phút");
  });
});

describe("workload hours", () => {
  it("formats minutes as Vietnamese hours", () => {
    expect(formatHours(90)).toBe("1,5 giờ");
    expect(formatHours(480)).toBe("8 giờ");
  });

  it("fills an input with a comma decimal or leaves it empty", () => {
    expect(hoursInput(90)).toBe("1,5");
    expect(hoursInput(100)).toBe("1,67");
    expect(hoursInput(null)).toBe("");
    expect(hoursInput(undefined)).toBe("");
  });

  it("reads hours written with a comma or a dot", () => {
    expect(parseHours("1,5", 600, "Giờ")).toBe(90);
    expect(parseHours(" 2.25 ", 600, "Giờ")).toBe(135);
    expect(parseHours("0", 600, "Giờ")).toBe(0);
  });

  it("treats an empty field as no value", () => {
    expect(parseHours("   ", 600, "Giờ")).toBeNull();
  });

  it("rejects text, negatives, extra decimals and values over the limit", () => {
    for (const value of ["abc", "-1", "1,234", "11"])
      expect(() => parseHours(value, 600, "Giờ làm")).toThrow("Giờ làm phải từ 0 đến 10 giờ.");
  });
});

describe("project resources", () => {
  it("lists planned and actual hours and budget as text", () => {
    expect(projectResourceValues(project())).toEqual(["40", "12.5", "1000000", "0"]);
  });

  it("accepts plain, comma and dot amounts", () => {
    expect(parseResourceAmount("12")).toBe(12);
    expect(parseResourceAmount(" 12,5 ")).toBe(12.5);
    expect(parseResourceAmount(".5")).toBe(0.5);
    expect(parseResourceAmount("1e3")).toBe(1000);
  });

  it("rejects negative, empty and malformed amounts", () => {
    for (const value of ["", "-1", "abc", "1.2.3", "1,000,000", "Infinity"])
      expect(parseResourceAmount(value)).toBeNull();
  });

  it("compares resource values in order", () => {
    expect(sameResourceValues(["1", "2"], ["1", "2"])).toBe(true);
    expect(sameResourceValues(["1", "2"], ["2", "1"])).toBe(false);
    expect(sameResourceValues(["1"], ["1", "2"])).toBe(false);
  });
});

describe("member permissions", () => {
  it("inherits only from permissions that can be adjusted", () => {
    for (const [permission, parent] of Object.entries(inheritedMemberPermissions)) {
      expect(adjustableMemberPermissions).toContain(permission);
      expect(adjustableMemberPermissions).toContain(parent);
    }
  });

  it("labels every role in both languages", () => {
    for (const label of Object.values(projectRoleLabels)) {
      expect(label.vi).not.toBe("");
      expect(label.en).not.toBe("");
    }
  });
});

describe("call connection errors", () => {
  it("distinguishes WebRTC negotiation failures from camera permission denials", () => {
    expect(isCallTransportFailure({ name: "NegotiationError" })).toBe(true);
    expect(describeCallConnectionError(new Error("PC manager is closed"))).toContain("gián đoạn");
    expect(isCallTransportFailure(new Error("NotAllowedError: camera denied"))).toBe(false);
  });

  it("explains a refused session", () => {
    expect(describeCallConnectionError(new ConnectionError("no", ConnectionErrorReason.NotAllowed)))
      .toContain("từ chối phiên này");
  });

  it("explains a timeout", () => {
    expect(describeCallConnectionError(new ConnectionError("slow", ConnectionErrorReason.Timeout)))
      .toContain("quá thời gian chờ");
  });

  it("gives the same advice for every unreachable-server reason", () => {
    const reasons = [ConnectionErrorReason.ServerUnreachable, ConnectionErrorReason.ServiceNotFound, ConnectionErrorReason.WebSocket];
    const messages = reasons.map((reason) => describeCallConnectionError(new ConnectionError("x", reason)));
    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toContain("chưa liên lạc được với LiveKit");
  });

  it("falls back to a general message for other errors", () => {
    expect(describeCallConnectionError(new Error("boom"))).toContain("Cuộc gọi chưa kết nối được");
  });
});

describe("selected attachment checks", () => {
  const getInfo = vi.mocked(FileSystem.getInfoAsync);
  afterEach(() => getInfo.mockReset());

  it("rejects too many files before reading any file size", async () => {
    const files = [1, 2, 3].map((n) => ({ uri: `file://${n}`, size: 10 }));
    await expect(selectedAttachmentValidationError(1, files)).resolves.toBe("Mỗi lần chỉ được chọn tối đa 3 tệp.");
    expect(getInfo).not.toHaveBeenCalled();
  });

  it("reads a missing size from the file and accepts a small file", async () => {
    getInfo.mockResolvedValue({ exists: true, size: 1024 } as never);
    await expect(selectedAttachmentValidationError(0, [{ uri: "file://a", name: "a.pdf" }])).resolves.toBeNull();
    expect(getInfo).toHaveBeenCalledWith("file://a");
  });

  it("rejects a file that is too large once its size is known", async () => {
    getInfo.mockResolvedValue({ exists: true, size: 6 * 1024 * 1024 } as never);
    await expect(selectedAttachmentValidationError(0, [{ uri: "file://big", name: "big.mp4" }]))
      .resolves.toBe("Tệp “big.mp4” vượt quá 5 MiB.");
  });

  it("reports a file whose size cannot be read", async () => {
    getInfo.mockResolvedValue({ exists: false } as never);
    await expect(selectedAttachmentValidationError(0, [{ uri: "file://gone", name: "gone.png" }]))
      .resolves.toBe("Không xác định được kích thước tệp “gone.png”.");
  });
});
