import { describe, expect, it } from "vitest";
import { projectChannelLabel } from "../src/mobile/domain/chat.ts";
import { dependencyCondition } from "../src/mobile/domain/taskDependencies.ts";
import { formatCopy, setUiLanguage, translateSystemCopy } from "../src/mobile/services/language.ts";

describe("DayMate interface language", () => {
  it("switches interface text while keeping user-entered values unchanged", () => {
    expect(formatCopy("en", "Mở chat với {0}", ["Nguyễn An"])).toBe("Open chat with Nguyễn An");
    expect(formatCopy("vi", "Mở chat với {0}", ["Nguyễn An"])).toBe("Mở chat với Nguyễn An");
    expect(formatCopy("en", "constructor")).toBe("constructor");
  });

  it("translates known system messages in both languages", () => {
    expect(translateSystemCopy("en", "Bình luận mới: Dự án Tháng Mười")).toBe("New comment: Dự án Tháng Mười");
    expect(translateSystemCopy("vi", "project access denied")).toBe("Bạn không có quyền truy cập dự án này.");
  });

  it("localizes the built-in channel while preserving custom channel names", () => {
    expect(projectChannelLabel({ isDefault: true, name: "Chung" }, "en")).toBe("General");
    expect(projectChannelLabel({ isDefault: false, name: "Chung" }, "en")).toBe("Chung");
  });

  it("localizes the whole dependency condition and preserves the task title", () => {
    const title = "Rà soát hồ sơ";
    try {
      setUiLanguage("en");
      expect(dependencyCondition("FS", title)).toBe(`Start after “${title}” finishes`);
      expect(dependencyCondition("SF", title)).toBe(`Done after “${title}” starts`);
      setUiLanguage("vi");
      expect(dependencyCondition("FS", title)).toBe(`Bắt đầu sau khi “${title}” hoàn thành`);
    } finally {
      setUiLanguage("vi");
    }
  });
});
