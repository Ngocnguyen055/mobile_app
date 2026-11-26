import { describe, expect, it } from "vitest";
import type { MessageStatus, StoredMessage } from "../src/mobile/domain/chat.ts";
import { groupDeliveryLabel } from "../src/mobile/utils/groupMessages.ts";

function deliveries(...statuses: MessageStatus[]): StoredMessage[] {
  return statuses.map((status, index) => ({
    message: {
      messageId: "message",
      sessionId: "session",
      senderId: "sender",
      receiverId: `recipient-${index}`,
      groupId: "group",
      type: "text",
      body: "Chào nhóm",
      timestamp: 1,
      sequence: 1,
    },
    status,
  }));
}

describe("mobile group chat status", () => {
  it("omits the status of incoming messages", () => {
    expect(groupDeliveryLabel(deliveries("received"), false)).toBeUndefined();
  });

  it("shows sent until all recipients read the message", () => {
    expect(groupDeliveryLabel(deliveries("queued", "queued"), true)).toBe("Đã gửi");
    expect(groupDeliveryLabel(deliveries("read", "delivered"), true)).toBe("Đã gửi");
    expect(groupDeliveryLabel(deliveries("read", "read"), true)).toBe("Đã xem 2/2");
  });

  it("distinguishes pending and failed sends", () => {
    expect(groupDeliveryLabel(deliveries("pending", "pending"), true)).toBe("Đang gửi");
    expect(groupDeliveryLabel(deliveries("failed", "failed"), true)).toBe("Không giao được");
    expect(groupDeliveryLabel(deliveries("delivered", "failed"), true)).toBe("Đã gửi · 1 lỗi");
  });
});
