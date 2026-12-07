import { AudioSession, LiveKitRoom, VideoTrack, registerGlobals, useConnectionState, useLocalParticipant, useParticipants, useTracks } from "@livekit/react-native";
import { ConnectionState, Track } from "livekit-client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Modal, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from "react-native-safe-area-context";
import { colors, displayFont } from "../../styles/theme.ts";
import Icon, { type IconName } from "../ui/Icon.tsx";

registerGlobals();

export type ProjectCallRoomProps = {
  url: string;
  token: string;
  channelName: string;
  composer: ReactNode;
  onLeave: () => void;
};

function CallControl({ label, icon, active, danger, disabled, onPress }: {
  label: string; icon: IconName; active?: boolean; danger?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.control, active && s.controlActive, danger && s.leave, (disabled || pressed) && s.faded]}>
      <Icon name={icon} size={20} color={active ? colors.workspace : colors.onWorkspace} />
      <Text style={[s.controlLabel, active && s.controlLabelActive]} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

function CallMedia({ composer, onLeave }: { composer: ReactNode; onLeave: () => void }) {
  const connection = useConnectionState();
  const participants = useParticipants();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare]);
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [working, setWorking] = useState(false);
  const changing = useRef(false);
  const connected = connection === ConnectionState.Connected;
  const shares = tracks.filter((track) => track.source === Track.Source.ScreenShare && track.publication && !track.publication.isMuted);

  const toggle = async (source: "mic" | "camera" | "screen") => {
    if (changing.current || !connected) return;
    changing.current = true;
    setWorking(true);
    try {
      const enabled = source === "mic" ? isMicrophoneEnabled : source === "camera" ? isCameraEnabled : isScreenShareEnabled;
      if (!enabled && Platform.OS === "android" && source !== "screen") {
        const permission = source === "mic" ? PermissionsAndroid.PERMISSIONS.RECORD_AUDIO : PermissionsAndroid.PERMISSIONS.CAMERA;
        if (await PermissionsAndroid.request(permission) !== PermissionsAndroid.RESULTS.GRANTED)
          throw new Error(source === "mic" ? "Bạn cần cho phép dùng mic để nói." : "Bạn cần cho phép dùng camera để bật video.");
      }
      if (source === "mic") await localParticipant.setMicrophoneEnabled(!enabled);
      if (source === "camera") await localParticipant.setCameraEnabled(!enabled);
      if (source === "screen") await localParticipant.setScreenShareEnabled(!enabled);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Chưa bật được thiết bị.";
      Alert.alert("Cuộc gọi", /disconnect|reconnect/i.test(message) ? "Kết nối phòng vừa gián đoạn. Hãy thử lại khi đã kết nối." : message);
    } finally {
      changing.current = false;
      setWorking(false);
    }
  };

  return (
    <>
      <Text style={s.status} accessibilityLiveRegion="polite">
        {connected ? `${participants.length} người tham gia` :
          connection === ConnectionState.Disconnected ? "Đã ngắt kết nối" : "Đang kết nối…"}
      </Text>
      <ScrollView style={s.media} contentContainerStyle={s.mediaContent}>
        {shares.map((track) => (
          <View key={track.participant.identity + track.source} style={s.shareTile}>
            <VideoTrack trackRef={track} objectFit="contain" style={s.video} />
            <Text style={s.shareName}>{track.participant.name || "Thành viên"} đang trình bày</Text>
          </View>
        ))}
        <View style={s.participants}>
          {participants.map((participant) => {
            const camera = tracks.find((track) => track.participant.identity === participant.identity &&
              track.source === Track.Source.Camera && track.publication && !track.publication.isMuted);
            const name = participant === localParticipant ? "Bạn" : participant.name || "Thành viên";
            return (
              <View style={s.tile} key={participant.identity}>
                {camera ? <VideoTrack trackRef={camera} mirror={participant === localParticipant} style={s.video} /> :
                  <View style={s.initial}><Text style={s.initialText}>{name.charAt(0).toUpperCase()}</Text></View>}
                <Text style={s.tileName} numberOfLines={1}>{name}</Text>
              </View>
            );
          })}
        </View>
        {connected && participants.length === 1 && <Text style={s.status}>Thành viên có thể vào từ cùng kênh.</Text>}
      </ScrollView>
      {composer}
      <View style={s.controls}>
        <CallControl label={isMicrophoneEnabled ? "Tắt mic" : "Bật mic"} icon={isMicrophoneEnabled ? "mic" : "mic-off"}
          active={isMicrophoneEnabled} disabled={!connected || working} onPress={() => void toggle("mic")} />
        <CallControl label={isCameraEnabled ? "Tắt camera" : "Bật camera"} icon={isCameraEnabled ? "video" : "video-off"}
          active={isCameraEnabled} disabled={!connected || working} onPress={() => void toggle("camera")} />
        <CallControl label={isScreenShareEnabled ? "Dừng chia sẻ" : "Chia sẻ màn hình"} icon="monitor"
          active={isScreenShareEnabled} disabled={!connected || working} onPress={() => void toggle("screen")} />
        <CallControl label="Rời cuộc gọi" icon="phone-off" danger onPress={onLeave} />
      </View>
    </>
  );
}

export default function ProjectCallRoom({ url, token, channelName, composer, onLeave }: ProjectCallRoomProps) {
  const [audioReady, setAudioReady] = useState(false);
  const [error, setError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const onConnectionError = useCallback(() => setError("Chưa kết nối được đến máy chủ cuộc gọi."), []);
  const onConnected = useCallback(() => setError(""), []);
  useEffect(() => {
    let active = true;
    const audio = AudioSession.startAudioSession().then(() => { if (active) setAudioReady(true); })
      .catch(() => { if (active) setError("Chưa khởi động được âm thanh."); });
    return () => { active = false; void audio.then(() => AudioSession.stopAudioSession()).catch(() => undefined); };
  }, []);
  return (
    <Modal visible animationType="slide" onRequestClose={onLeave} statusBarTranslucent>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={s.page}>
          <View style={s.header}>
            <Icon name="hash" size={18} color={colors.highlight} />
            <Text accessibilityRole="header" numberOfLines={1} style={s.heading}>{channelName}</Text>
            {!!composer && <Pressable accessibilityRole="button" accessibilityLabel="Nhắn tin hoặc gửi tệp vào kênh"
              accessibilityState={{ expanded: composerOpen }} onPress={() => setComposerOpen(!composerOpen)} style={s.close}>
              <Icon name="message-square" color={composerOpen ? colors.highlight : colors.onWorkspace} />
            </Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng cuộc gọi" onPress={onLeave} style={s.close}>
              <Icon name="x" color={colors.onWorkspace} />
            </Pressable>
          </View>
          {!!error && <Text style={s.status}>{error}</Text>}
          {audioReady ? (
            <LiveKitRoom serverUrl={url} token={token} audio={false} video={false}
              onConnected={onConnected} onError={onConnectionError}>
              <CallMedia composer={composerOpen ? composer : null} onLeave={onLeave} />
            </LiveKitRoom>
          ) : <Text style={s.status}>{error ? "Bạn có thể đóng phòng và thử lại." : "Đang chuẩn bị…"}</Text>}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.workspace },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8 },
  heading: { flex: 1, fontSize: 21, fontFamily: displayFont, fontWeight: "700", color: colors.onWorkspace },
  close: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  status: { color: colors.onWorkspaceMuted, fontSize: 13, paddingHorizontal: 16, paddingVertical: 7 },
  media: { flex: 1 },
  mediaContent: { gap: 10, padding: 12 },
  participants: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { width: "47.5%", flexGrow: 1, maxWidth: "50%", aspectRatio: 1.2, borderRadius: 13, overflow: "hidden", backgroundColor: colors.workspaceRaised, alignItems: "center", justifyContent: "center" },
  shareTile: { aspectRatio: 1.55, borderRadius: 13, overflow: "hidden", backgroundColor: "#12201A" },
  video: { position: "absolute", inset: 0 },
  tileName: { position: "absolute", bottom: 7, left: 7, right: 7, color: colors.onWorkspace, fontSize: 12, fontWeight: "700", padding: 4, backgroundColor: "#202F29DD" },
  shareName: { position: "absolute", bottom: 8, left: 10, color: colors.onWorkspace, backgroundColor: "#202F29DD", padding: 5 },
  initial: { width: 42, height: 42, borderRadius: 12, borderTopRightRadius: 4, backgroundColor: colors.workspaceBorder, alignItems: "center", justifyContent: "center" },
  initialText: { fontSize: 19, fontWeight: "800", color: colors.onWorkspace },
  controls: { flexDirection: "row", gap: 6, paddingHorizontal: 10, paddingVertical: 9 },
  control: { flex: 1, minHeight: 66, gap: 5, borderRadius: 12, backgroundColor: colors.workspaceRaised, alignItems: "center", justifyContent: "center", padding: 4 },
  controlActive: { backgroundColor: colors.highlight },
  controlLabel: { fontSize: 11, fontWeight: "700", color: colors.onWorkspace, textAlign: "center" },
  controlLabelActive: { color: colors.workspace },
  leave: { backgroundColor: colors.dangerDark },
  faded: { opacity: 0.62 },
});
