import type { Express } from "express";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { z } from "zod";
import { canDirectChat } from "../directChatService.ts";
import { User } from "../models.ts";
import { getProjectChatGroup, HttpError, projectAccess, requireWritable } from "../projectAccess.ts";
import { keepChatCall, leaveChatCall, requireActiveCall } from "./callPresence.ts";
import { chatGroupId, objectId } from "./schemas.ts";

type CallAddress = { key: string } & ({ groupId: string; peerId?: never } | { peerId: string; groupId?: never });

function callAddress(userId: string, params: { groupId?: string; peerId?: string }): CallAddress {
  if (params.groupId !== undefined) {
    const groupId = chatGroupId.parse(params.groupId);
    return { key: groupId, groupId };
  }
  const peerId = objectId.parse(params.peerId).toLowerCase();
  return { key: "direct-" + [userId, peerId].sort().join("-"), peerId };
}

async function requireCallAccess(address: CallAddress, userId: string) {
  if (address.peerId !== undefined) {
    if (!await canDirectChat(userId, address.peerId))
      throw new HttpError(403, "Không thể gọi cho người dùng này.", "CALL_UNAVAILABLE");
    return { key: address.key, members: [userId, address.peerId] };
  }
  const group = await getProjectChatGroup(address.groupId);
  if (!group || group.deleted || !group.members.includes(userId))
    throw new HttpError(404, "Kênh họp không khả dụng.", "CALL_UNAVAILABLE");
  const access = await projectAccess(group.projectId, userId);
  requireWritable(access);
  return {
    key: address.key, members: group.members,
    channel: {
      groupId: address.groupId, projectId: group.projectId, projectName: access.project.name,
      channelName: group.name, isDefaultChannel: group.isDefault,
    },
  };
}

function callConfiguration() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: apiKey, LIVEKIT_API_SECRET: apiSecret } = process.env;
  if (!url || !apiKey || !apiSecret)
    throw new HttpError(503, "Máy chủ chưa cấu hình dịch vụ cuộc gọi.");
  const protocol = URL.canParse(url) && new URL(url).protocol;
  if (protocol !== "wss:" && !(protocol === "ws:" && process.env.NODE_ENV !== "production"))
    throw new HttpError(503, "Địa chỉ máy chủ cuộc gọi cần dùng WSS.");
  return { url, apiKey, apiSecret };
}

const callTarget = z.object({ callId: z.string().uuid().optional() }).strict();
const callPresence = callTarget.extend({ participantId: z.string().uuid() });
const callPaths = (action: string) => [`/chat/groups/:groupId/${action}`, `/chat/direct/:peerId/${action}`];

export function installChatCallRoutes(app: Express) {
  app.post(callPaths("call-token"), async (req, res) => {
    const userId = req.userId!;
    const address = callAddress(userId, req.params);
    const { callId } = callTarget.parse(req.body ?? {});
    await requireCallAccess(address, userId);
    const { url, apiKey, apiSecret } = callConfiguration();
    if (callId) await requireActiveCall(address.key, callId);
    const user = await User.findById(userId).select("name").lean();
    if (!user) throw new HttpError(401, "Tài khoản không còn khả dụng.");
    const token = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: user.name,
      ttl: 300,
    });
    token.addGrant({
      room: address.groupId ? `daymate-channel-${address.groupId}` : `daymate-${address.key}`,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
      canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE],
    });
    res.set("Cache-Control", "no-store").json({ url, token: await token.toJwt() });
  });

  app.post(callPaths("call-presence"), async (req, res) => {
    const userId = req.userId!;
    const input = callPresence.parse(req.body);
    const scope = await requireCallAccess(callAddress(userId, req.params), userId);
    callConfiguration();
    const callId = await keepChatCall(scope, userId, input);
    res.set("Cache-Control", "no-store").json({ callId });
  });

  app.delete(callPaths("call-presence"), async (req, res) => {
    const userId = req.userId!;
    await leaveChatCall(callAddress(userId, req.params).key, userId, callPresence.parse(req.body));
    res.status(204).end();
  });
}
