import { describe, expect, it } from "vitest";
import { parseDirectCommand, isExplicitRequest } from "../backend/projects/assistantCommands.ts";
import { parseEventText } from "../backend/projects/assistantCalendar.ts";

describe("Level 3 explicit commands", () => {
  it.each([
    ["Tạo cho tôi một dự án Hội sách", "create", "project", "Hội sách"],
    ["Lập dự án con “Truyền thông”", "create", "project", "Truyền thông"],
    ["Tạo giúp mình một dự án mới có tên là Hội sách", "create", "project", "Hội sách"],
    ["Tạo việc In vé", "create", "task", "In vé"],
    ["Duyệt công việc “In vé”", "approve", "task", "In vé"],
    ['Approve the task "Review API"', "approve", "task", "Review API"],
    ["Đổi tên dự án “Tháng tư” thành “Hè”", "rename", "project", "Tháng tư"],
    ["Dời lịch “Họp nhóm” sang 15h ngày mai", "move", "event", "Họp nhóm"],
    ["Xóa sự kiện “Học”", "remove", "event", "Học"],
  ])("%s", (text, operation, entity, name) => {
    expect(parseDirectCommand(text)).toMatchObject({ entity, operation, name });
  });

  it.each(["Tạo dự án mới", "Tạo dự án kiểu gì", "Tạo việc Học 14h", "Xóa việc A", "Duyệt tất cả công việc", "Xóa dự án “Đồ án” được không?",
    "Đừng xóa dự án “Hội sách”", "Nếu xong thì xóa việc “In vé”", "Tạo dự án A rồi xóa dự án B",
    "Delete project “A” and “B”", "Tạo việc In vé giao cho Hùng", "Tạo dự án “A” và “B”",
    "Xóa lịch “Học” ngày mai", "Ví dụ tạo dự án Alpha", "Cho tôi xem cách xóa dự án “ABC”"])
  ("does not perform %s", text => expect(parseDirectCommand(text)).toBeNull());

  it("does not automatically save a question or a preview", () => {
    expect(isExplicitRequest("Tạo lịch họp từ 13h tới 14h mai được không?")).toBe(false);
    expect(isExplicitRequest("Tạo bản nháp lịch “Họp” từ 13h tới 14h mai")).toBe(false);
  });
});

describe("Vietnamese calendar phrases", () => {
  const now = new Date("2026-12-20T07:00:00+07:00");
  it.each([
    ["Tạo cho tôi lịch họp lúc 1 giờ chiều đến 2 rưỡi chiều ngày mai", "họp", "2026-12-21", "13:00", 90],
    ["Tạo lịch họp với Mai lúc 9h ngày mai trong một tiếng rưỡi", "họp với Mai", "2026-12-21", "09:00", 90],
    ["Tạo lịch học từ 23h tối nay đến 1h sáng mai", "học", "2026-12-20", "23:00", 120],
    ["Tạo lịch học ngày mai lúc 9h trong 1 tiếng 30 phút", "học", "2026-12-21", "09:00", 90],
    ["Tạo lịch học ngày mai lúc 9h trong nửa tiếng", "học", "2026-12-21", "09:00", 30],
  ])("%s", (text, title, day, time, duration) => {
    expect(parseEventText(text, now)).toMatchObject({ title, day, time, duration, invalid: false });
  });

  it("does not turn a person's name into tomorrow", () => {
    expect(parseEventText("Tạo lịch họp với Mai lúc 9h", now)).toMatchObject({ title: "họp với Mai", day: null });
  });
});
