import type { Express } from "express";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { User } from "../models.ts";
import { getProjectChatGroup, HttpError, projectAccess, requireWritable } from "../projectAccess.ts";
import { chatGroupId } from "./schemas.ts";

export function installChatCallRoutes(app: Express) {
  app.post("/chat/groups/:groupId/call-token", async (req, res) => {
    const groupId = chatGroupId.parse(req.params.groupId);
    const userId = req.userId!;
    const group = await getProjectChatGroup(groupId);
    if (!group || group.deleted || !group.members.includes(userId))
      throw new HttpError(404, "Kênh họp không khả dụng.");
    const access = await projectAccess(group.projectId, userId);
    requireWritable(access);
    const { LIVEKIT_URL: url, LIVEKIT_API_KEY: apiKey, LIVEKIT_API_SECRET: apiSecret } = process.env;
    if (!url || !apiKey || !apiSecret)
      throw new HttpError(503, "Máy chủ chưa cấu hình dịch vụ cuộc gọi.");
    const protocol = URL.canParse(url) && new URL(url).protocol;
    if (protocol !== "wss:" && !(protocol === "ws:" && process.env.NODE_ENV !== "production"))
      throw new HttpError(503, "Địa chỉ máy chủ cuộc gọi cần dùng WSS.");
    const user = await User.findById(userId).select("name").lean();
    if (!user) throw new HttpError(401, "Tài khoản không còn khả dụng.");
    const token = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: user.name,
      ttl: 300,
    });
    token.addGrant({
      room: `daymate-channel-${groupId}`,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
      canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE],
    });
    res.set("Cache-Control", "no-store").json({ url, token: await token.toJwt() });
  });
}
