export const channelCallRingMs = 35_000;
export const channelCallHeartbeatMs = 12_000;

export type ChannelCallInfo = {
  kind?: "group";
  projectId: string;
  projectName: string;
  channelName: string;
  isDefaultChannel: boolean;
  callerName: string;
  endedAt?: number;
};

export type DirectCallInfo = {
  kind: "direct";
  callerName: string;
  answeredAt?: number;
  endedAt?: number;
};

export type ChatCallInfo = ChannelCallInfo | DirectCallInfo;
