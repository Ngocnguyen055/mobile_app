import { describe, expect, it } from "vitest";

import { errorMessage } from "../src/mobile/utils/errors.ts";

describe("errorMessage", () => {
  it("uses the message of an Error", () => {
    expect(errorMessage(new Error("Mất kết nối"))).toBe("Mất kết nối");
    expect(errorMessage(new TypeError("bad type"), "Dự phòng")).toBe("bad type");
  });

  it("keeps an empty Error message instead of the fallback", () => {
    expect(errorMessage(new Error(""), "Dự phòng")).toBe("");
  });

  it("turns other thrown values into text", () => {
    expect(errorMessage("offline")).toBe("offline");
    expect(errorMessage(404)).toBe("404");
    expect(errorMessage(null)).toBe("null");
    expect(errorMessage(undefined)).toBe("undefined");
  });

  it("uses the fallback for values that are not Errors", () => {
    expect(errorMessage("offline", "Chưa tải được lịch sử.")).toBe("Chưa tải được lịch sử.");
    expect(errorMessage({ code: 500 }, "Chưa lưu được.")).toBe("Chưa lưu được.");
  });
});
