import type { Express, Request } from "express";
import { z } from "zod";
import { ChatMessageRecord, ChatThreadReply, User } from "../models.ts";
import { HttpError, getProjectChatGroup, idOf, requireWritable, projectAccess, withWritableProject } from "../projectAccess.ts";
import type { ClientSession } from "mongoose";
import { chatGroupId, objectId } from "./schemas.ts";

const route = "/projects/:projectId/chat-groups/:groupId/threads/:messageId/:senderId";
function threadKey(req: Request) {
  return {
    project: objectId.parse(req.params.projectId),
    groupId: chatGroupId.parse(req.params.groupId),
    messageId: chatGroupId.parse(req.params.messageId),
    sender: objectId.parse(req.params.senderId),
  };
}

async function parentMessage(key: ReturnType<typeof threadKey>, userId: string, session?: ClientSession) {
  const group = await getProjectChatGroup(key.groupId);
  if (!group || group.deleted || group.projectId !== key.project || !group.members.includes(userId))
    throw new HttpError(404, "Không tìm thấy cuộc thảo luận.");
  const parent = await ChatMessageRecord.findOne({
    ...key, type: { $ne: "call" }, recalledAt: null, hiddenFor: { $ne: userId },
    $or: [{ sender: userId }, { receiver: userId }],
  }).select("_id").session(session ?? null).lean();
  if (!parent) throw new HttpError(404, "Tin nhắn này không còn khả dụng.");
}

export function installChatThreadRoutes(app: Express) {
  app.get(route, async (req, res) => {
    const userId = req.userId!;
    const key = threadKey(req);
    await projectAccess(key.project, userId);
    await parentMessage(key, userId);
    const replies = await ChatThreadReply.find(key).sort({ createdAt: -1, _id: -1 }).limit(100)
      .populate<{ author: { name: string } | null }>("author", "name").lean();
    return res.json(replies.reverse().map((reply) => ({
      id: idOf(reply._id), authorName: reply.author?.name ?? "", body: reply.body, createdAt: reply.createdAt,
    })));
  });

  app.post(route, async (req, res) => {
    const userId = req.userId!;
    const key = threadKey(req);
    const { body, clientId } = z.object({ body: z.string().trim().min(1).max(3000), clientId: z.string().uuid() }).strict().parse(req.body);
    const saved = await withWritableProject(key.project, userId, async (access, session) => {
      requireWritable(access);
      await parentMessage(key, userId, session);
      return ChatThreadReply.findOneAndUpdate({ ...key, author: userId, clientId }, {
        $setOnInsert: { ...key, author: userId, body, clientId },
      }, { new: true, upsert: true, session, timestamps: false, setDefaultsOnInsert: true })
        .lean();
    });
    if (!saved) throw new HttpError(409, "Chưa lưu được phản hồi.");
    const author = await User.findById(userId).select("name").lean();
    return res.status(201).json({ id: idOf(saved._id), authorName: author?.name ?? "", body: saved.body, createdAt: saved.createdAt });
  });
}
