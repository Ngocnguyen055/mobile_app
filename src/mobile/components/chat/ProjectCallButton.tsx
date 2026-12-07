import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Alert, Keyboard, NativeModules, Pressable } from "react-native";
import { requestChannelCall } from "../../services/api/chat.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import type { ProjectCallRoomProps } from "./ProjectCallRoom.tsx";

export default function ProjectCallButton({ channelId, channelName, composer }: {
  channelId: string;
  channelName: string;
  composer: ReactNode;
}) {
  const [joining, setJoining] = useState(false);
  const [session, setSession] = useState<{
    View: ComponentType<ProjectCallRoomProps>;
    url: string;
    token: string;
  } | null>(null);
  const active = useRef(false);
  const pending = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const join = async () => {
    if (pending.current) return;
    pending.current = true;
    setJoining(true);
    Keyboard.dismiss();
    try {
      const credentials = await requestChannelCall(channelId);
      if (!NativeModules.LivekitReactNativeModule)
        throw new Error("Cần cài bản Android mới có hỗ trợ gọi và chia sẻ màn hình.");
      const { default: Room } = await import("./ProjectCallRoom.tsx");
      if (active.current) setSession({ ...credentials, View: Room });
    } catch (cause) {
      if (active.current)
        Alert.alert("Cuộc gọi nhóm", cause instanceof Error ? cause.message : "Chưa mở được phòng.");
    } finally {
      pending.current = false;
      if (active.current) setJoining(false);
    }
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Vào phòng gọi của kênh"
        accessibilityState={{ busy: joining }} disabled={joining} onPress={() => void join()}
        style={groupStyles.headerButton}>
        <Icon name={joining ? "loader" : "video"} size={19} color={colors.primaryDark} />
      </Pressable>
      {session && <session.View channelName={channelName} url={session.url} token={session.token}
        composer={composer} onLeave={() => setSession(null)} />}
    </>
  );
}
