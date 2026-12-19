import type { Express, Request } from "express";
import type { ClientSession } from "mongoose";
import { chatAttachmentMetadata } from "../directChatService.ts";
import { objectId } from "../http/validation.ts";
import { ChatChannelPin, ChatGroupRecord, ChatMessageRecord } from "../models.ts";
import { HttpError, projectAccess, projectMemberIds, withWritableProject, type ProjectAccess } from "../projectAccess.ts";
import { projectId } from "./mutations.ts";
import { chatGroupId } from "./schemas.ts";

const groupPinsPath = "/projects/:projectId/chat-groups/:groupId/pins";

async function ensureChannel(access: ProjectAccess, groupId: string, userId: string, session?: ClientSession) {
  if (!projectMemberIds(access.project).includes(userId))
    throw new HttpError(403, "Bạn chưa tham gia kênh chat này.");
  if (groupId === access.project.chatGroupId) return;
  const channel = await ChatGroupRecord.exists({
    groupId,
    project: access.project._id,
    deletedAt: null,
  }).session(session ?? null);
  if (!channel) throw new HttpError(404, "Không tìm thấy kênh chat này.");
}

const pinKey = (req: Request) => ({
  groupId: chatGroupId.parse(req.params.groupId),
  messageId: chatGroupId.parse(req.params.messageId),
  sender: objectId.parse(req.params.senderId),
});

type ChannelMessage = {
  timestamp: number;
  body: string;
  attachments: { _id: unknown; name: string; mime: string; size: number }[];
  groupId: string;
  recalledAt?: Date | null;
};

export function installProjectChatPinRoutes(app: Express) {
  app.get(groupPinsPath, async (req, res) => {
    const groupId = chatGroupId.parse(req.params.groupId);
    const userId = req.userId!;
    const access = await projectAccess(projectId(req), userId);
    await ensureChannel(access, groupId, userId);
    const pins = await ChatChannelPin.find({ groupId })
      .sort({ createdAt: -1, _id: -1 })
      .populate<{ record: ChannelMessage | null }>({
        path: "record",
        select: "groupId body attachments timestamp recalledAt",
        populate: { path: "attachments", select: "name mime size" },
      })
      .lean();
    return res.json(pins.flatMap((pin) => pin.record?.groupId === groupId && !pin.record.recalledAt ? [{
      messageId: pin.messageId,
      senderId: String(pin.sender),
      pinnedBy: String(pin.pinnedBy),
      pinnedAt: pin.createdAt,
      body: pin.record.body,
      timestamp: pin.record.timestamp,
      attachments: (pin.record.attachments ?? []).map(chatAttachmentMetadata),
    }] : []));
  });

  app.put(`${groupPinsPath}/:messageId/:senderId`, async (req, res) => {
    const key = pinKey(req);
    const userId = req.userId!;
    await withWritableProject(projectId(req), userId, async (access, session) => {
      await ensureChannel(access, key.groupId, userId, session);
      const record = await ChatMessageRecord.findOne({
        ...key,
        type: { $ne: "call" },
        recalledAt: null,
        $or: [{ sender: userId }, { receiver: userId }],
      }).select("_id").session(session);
      if (!record) throw new HttpError(404, "Tin nhắn chưa có trên máy chủ hoặc không thuộc kênh.");
      await ChatChannelPin.updateOne(
        key,
        { $setOnInsert: { record: record._id, pinnedBy: userId } },
        { session, upsert: true },
      );
    }, "pinMessages");
    return res.status(204).end();
  });

  app.delete(`${groupPinsPath}/:messageId/:senderId`, async (req, res) => {
    const key = pinKey(req);
    const userId = req.userId!;
    await withWritableProject(projectId(req), userId, async (access, session) => {
      await ensureChannel(access, key.groupId, userId, session);
      await ChatChannelPin.deleteOne(key, { session });
    }, "pinMessages");
    return res.status(204).end();
  });
}
