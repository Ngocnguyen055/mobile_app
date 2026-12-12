import { describe, expect, it } from "vitest";
import type {
  ChatMessage,
  StoredMessage,
} from "../src/mobile/domain/chat.ts";
import {
  canSendDirect,
  directMessageStatusLabel,
  directMessagesForContact,
  hasNewDirectIncomingMessage,
  latestDirectMessagesByContact,
} from "../src/mobile/domain/directChatPolicy.ts";

const CURRENT = "peer-a";
const CONTACT = "peer-b";
const OTHER = "peer-c";
const SESSION = "10000000-0000-4000-8000-000000000001";
const GROUP = "20000000-0000-4000-8000-000000000001";

function stored(
  id: string,
  senderId: string,
  receiverId: string,
  timestamp: number,
  groupId?: string | null,
  type: ChatMessage["type"] = "text",
): StoredMessage {
  return {
    message: {
      messageId: id,
      sessionId: SESSION,
      senderId,
      receiverId,
      groupId,
      type,
      timestamp,
      body: type === "text" ? id : "",
      attachments:
        type === "attachment"
          ? [
              {
                id: "507f1f77bcf86cd799439011",
                name: "anh.png",
                mime: "image/png",
                size: 123,
              },
            ]
          : undefined,
      sequence: 1,
    },
    status: senderId === CURRENT ? "delivered" : "received",
  };
}

describe("mobile direct-chat policy", () => {
  it("keeps direct text and attachments while excluding group/other contacts", () => {
    const later = stored(
      "00000000-0000-4000-8000-000000000002",
      CURRENT,
      CONTACT,
      20,
      null,
    );
    const earlierInbound = stored(
      "00000000-0000-4000-8000-000000000001",
      CONTACT,
      CURRENT,
      10,
    );
    const group = stored(
      "00000000-0000-4000-8000-000000000003",
      CURRENT,
      CONTACT,
      5,
      GROUP,
    );
    const anotherContact = stored(
      "00000000-0000-4000-8000-000000000005",
      CURRENT,
      OTHER,
      7,
    );
    const attachment = stored(
      "00000000-0000-4000-8000-000000000006",
      CONTACT,
      CURRENT,
      15,
      null,
      "attachment",
    );

    expect(
      directMessagesForContact(
        [
          later,
          group,
          anotherContact,
          attachment,
          earlierInbound,
        ],
        CURRENT,
        CONTACT,
      ).map((row) => row.message.messageId),
    ).toEqual([
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000006",
      "00000000-0000-4000-8000-000000000002",
    ]);
  });

  it("uses the last direct message from the thread as the conversation preview", () => {
    const first = stored("a", CURRENT, CONTACT, 10);
    const last = stored("b", CONTACT, CURRENT, 10, null, "attachment");
    const other = stored("other", CURRENT, OTHER, 5);
    const group = stored("group", CURRENT, CONTACT, 20, GROUP);
    const unrelated = stored("unrelated", CONTACT, OTHER, 25);
    const rows = [last, group, other, unrelated, first];

    const previews = latestDirectMessagesByContact(rows, CURRENT);
    expect(previews.get(CONTACT)).toBe(directMessagesForContact(rows, CURRENT, CONTACT).at(-1));
    expect([...previews.entries()]).toEqual([[CONTACT, last], [OTHER, other]]);
  });

  it("notices incoming messages at the recent end without treating older history or updates as new", () => {
    const lastReceived = stored("last", CONTACT, CURRENT, 20);
    const previous = [lastReceived];
    const older = stored("older", CONTACT, CURRENT, 10);
    const outgoing = stored("sent", CURRENT, CONTACT, 30);
    const incoming = stored("incoming", CONTACT, CURRENT, 35);
    const simultaneous = stored("same-time", CONTACT, CURRENT, 20);
    const recalled = { ...incoming, message: { ...incoming.message, recalledAt: "2026-12-12" } };

    expect(hasNewDirectIncomingMessage([], [lastReceived], CONTACT)).toBe(false);
    expect(hasNewDirectIncomingMessage(previous, [older, { ...lastReceived, status: "read" }, outgoing], CONTACT)).toBe(false);
    expect(hasNewDirectIncomingMessage(previous, [lastReceived, recalled], CONTACT)).toBe(false);
    expect(hasNewDirectIncomingMessage(previous, [lastReceived, outgoing, incoming], CONTACT)).toBe(true);
    expect(hasNewDirectIncomingMessage(previous, [lastReceived, simultaneous], CONTACT)).toBe(true);
  });

  it("maps delivery states and validates the composer", () => {
    expect(directMessageStatusLabel("pending", true)).toBe("Đang gửi");
    expect(directMessageStatusLabel("queued", true)).toBe("Đã gửi");
    expect(directMessageStatusLabel("sent", true)).toBe("Đã gửi");
    expect(directMessageStatusLabel("delivered", true)).toBe("Đã gửi");
    expect(directMessageStatusLabel("read", true)).toBe("Đã xem");
    expect(directMessageStatusLabel("failed", true)).toBe("Gửi thất bại");
    expect(directMessageStatusLabel("received", false)).toBeUndefined();
    expect(directMessageStatusLabel("read", false)).toBeUndefined();
    expect(canSendDirect(" Xin chào ", CONTACT, false)).toBe(true);
    expect(canSendDirect("   ", CONTACT, false)).toBe(false);
    expect(canSendDirect("x", undefined, false)).toBe(false);
    expect(canSendDirect("x", CONTACT, true)).toBe(false);
    expect(canSendDirect("x".repeat(4001), CONTACT, false)).toBe(false);
  });
});
