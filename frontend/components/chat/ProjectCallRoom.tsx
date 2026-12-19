import { useLanguage, useUiCopy } from "../../services/language.ts";
import { AudioSession, LiveKitRoom, VideoTrack, registerGlobals, useConnectionState, useLocalParticipant, useParticipants, useTracks } from "@livekit/react-native";
import { ConnectionState, Track } from "livekit-client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from "react-native-safe-area-context";
import { colors, displayFont } from "../../styles/theme.ts";
import { describeCallConnectionError, isCallTransportFailure } from "../../domain/callFeedback.ts";
import Icon, { type IconName } from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";

registerGlobals();

export type ProjectCallRoomProps = {
  url: string;
  token: string;
  title: string;
  isDirect: boolean;
  attempt: number;
  retrying: boolean;
  retryError: string;
  composer: ReactNode;
  onConnectionChange: (connected: boolean) => void;
  onRetry: () => void;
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

function CallMedia({ composer, isDirect, onConnectionChange, onLeave }: Pick<ProjectCallRoomProps, "composer" | "isDirect" | "onConnectionChange" | "onLeave">) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const { show: showDialog } = useDialog();
  const connection = useConnectionState();
  const participants = useParticipants();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare]);
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [working, setWorking] = useState(false);
  const changing = useRef(false);
  const connected = connection === ConnectionState.Connected;
  useEffect(() => {
    onConnectionChange(connected);
    return () => onConnectionChange(false);
  }, [connected, onConnectionChange]);
  const active = useRef(false);
  useEffect(() => {
    active.current = connected;
    return () => { active.current = false; };
  }, [connected]);
  const shares = tracks.filter((track) => track.source === Track.Source.ScreenShare && track.publication && !track.publication.isMuted);

  const toggle = async (source: "mic" | "camera" | "screen") => {
    if (changing.current || !active.current) return;
    changing.current = true;
    setWorking(true);
    try {
      const enabled = source === "mic" ? isMicrophoneEnabled : source === "camera" ? isCameraEnabled : isScreenShareEnabled;
      if (!enabled && Platform.OS === "android" && source !== "screen") {
        const permission = source === "mic" ? PermissionsAndroid.PERMISSIONS.RECORD_AUDIO : PermissionsAndroid.PERMISSIONS.CAMERA;
        if (await PermissionsAndroid.request(permission) !== PermissionsAndroid.RESULTS.GRANTED) {
          showDialog(uiCopy("Thiếu quyền thiết bị"), source === "mic" ? uiCopy("Cho phép DayMate dùng mic trong cài đặt Android để nói.") : uiCopy("Cho phép DayMate dùng camera trong cài đặt Android để bật video."));
          return;
        }
      }
      if (!active.current) return;
      if (source === "mic") await localParticipant.setMicrophoneEnabled(!enabled);
      if (source === "camera") await localParticipant.setCameraEnabled(!enabled);
      if (source === "screen") await localParticipant.setScreenShareEnabled(!enabled);
    } catch (cause) {
      const detail = typeof cause === "object" && cause ? ["name", "message"].map((key) => Reflect.get(cause, key)).join(" ") : String(cause);
      if (source === "screen" && /NotAllowedError/i.test(detail)) return;
      if (!active.current) return;
      const interrupted = isCallTransportFailure(cause);
      const message = interrupted ? uiCopy("Kết nối phòng vừa gián đoạn. Hãy thử lại khi đã kết nối.") :
        source === "screen" ? uiCopy("Chưa đổi được chế độ chia sẻ. Nếu đang bắt đầu chia sẻ, hãy chọn màn hình và xác nhận trong hộp thoại Android.") :
          uiCopy("Chưa truy cập được thiết bị. Kiểm tra quyền của DayMate và thử lại.");
      showDialog(uiCopy("Cuộc gọi"), message, interrupted ? [
        { text: uiCopy("Đóng"), style: "cancel" },
        { text: uiCopy("Thử lại"), onPress: () => void toggle(source) },
      ] : undefined);
    } finally {
      changing.current = false;
      setWorking(false);
    }
  };

  return (
    <>
      <Text style={s.status} accessibilityLiveRegion="polite">
        {connected ? uiCopy("{0} người tham gia", participants.length) :
          connection === ConnectionState.Reconnecting || connection === ConnectionState.SignalReconnecting ? uiCopy("Đang kết nối lại…") : uiCopy("Đang kết nối tới phòng…")}
      </Text>
      <ScrollView style={s.media} contentContainerStyle={s.mediaContent} removeClippedSubviews={false}>
        {shares.map((track) => (
          <View key={track.participant.identity + track.source} style={s.shareTile}>
            <VideoTrack trackRef={track} objectFit="contain" style={s.video} />
            <Text style={s.shareName}>{track.participant.name || uiCopy("Thành viên")} {uiCopy("đang trình bày")}</Text>
          </View>
        ))}
        <View style={s.participants}>
          {participants.map((participant) => {
            const camera = tracks.find((track) => track.participant.identity === participant.identity &&
              track.source === Track.Source.Camera && track.publication && !track.publication.isMuted);
            const name = participant === localParticipant ? uiCopy("Bạn") : participant.name || uiCopy("Thành viên");
            return (
              <View style={s.tile} key={participant.identity}>
                {camera ? <VideoTrack trackRef={camera} mirror={participant === localParticipant} style={s.video} /> :
                  <View style={s.initial}><Text style={s.initialText}>{name.charAt(0).toUpperCase()}</Text></View>}
                <Text style={s.tileName} numberOfLines={1}>{name}</Text>
              </View>
            );
          })}
        </View>
        {connected && participants.length === 1 && <Text style={s.status}>{isDirect ? t("Đang chờ người kia nghe máy…", "Waiting for the other person to answer…") : uiCopy("Thành viên có thể vào từ cùng kênh.")}</Text>}
      </ScrollView>
      {composer}
      <View style={s.controls}>
        <CallControl label={isMicrophoneEnabled ? uiCopy("Tắt mic") : uiCopy("Bật mic")} icon={isMicrophoneEnabled ? "mic" : "mic-off"}
          active={isMicrophoneEnabled} disabled={!connected || working} onPress={() => void toggle("mic")} />
        <CallControl label={isCameraEnabled ? uiCopy("Tắt camera") : uiCopy("Bật camera")} icon={isCameraEnabled ? "video" : "video-off"}
          active={isCameraEnabled} disabled={!connected || working} onPress={() => void toggle("camera")} />
        <CallControl label={isScreenShareEnabled ? uiCopy("Dừng chia sẻ") : uiCopy("Chia sẻ màn hình")} icon="monitor"
          active={isScreenShareEnabled} disabled={!connected || working} onPress={() => void toggle("screen")} />
        <CallControl label={uiCopy("Rời cuộc gọi")} icon="phone-off" danger onPress={onLeave} />
      </View>
    </>
  );
}

export default function ProjectCallRoom({ url, token, title, isDirect, attempt, retrying, retryError, composer, onConnectionChange, onRetry, onLeave }: ProjectCallRoomProps) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const [audioReady, setAudioReady] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [failure, setFailure] = useState<{ attempt: number; message: string } | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const connectedAttempt = useRef(0);
  const onConnectionError = useCallback((error: Error) => setFailure({ attempt, message: describeCallConnectionError(error) }), [attempt]);
  const onConnected = useCallback(() => { connectedAttempt.current = attempt; setFailure(null); }, [attempt]);
  const onDisconnected = useCallback(() => {
    if (connectedAttempt.current !== attempt) return;
    connectedAttempt.current = 0;
    setFailure({ attempt, message: uiCopy("Kết nối với phòng vừa bị gián đoạn. Hãy thử lại để vào phòng.") });
  }, [attempt]);
  useEffect(() => {
    let active = true;
    const audio = AudioSession.startAudioSession().then(() => { if (active) setAudioReady(true); })
      .catch(() => { if (active) setAudioError(true); });
    return () => { active = false; void audio.then(() => AudioSession.stopAudioSession()).catch(() => undefined); };
  }, []);
  const error = retryError || (audioError ? uiCopy("DayMate chưa khởi động được âm thanh trên thiết bị. Hãy mở lại phòng để thử lại.") :
    failure?.attempt === attempt ? failure.message : "");
  return (
    <DialogModal visible animationType="slide" onRequestClose={onLeave} statusBarTranslucent>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <KeyboardAvoidingView style={s.page} behavior={Platform.OS === "android" ? "height" : "padding"} enabled={composerOpen}>
        <SafeAreaView style={s.page}>
          <View style={s.header}>
            <Icon name={isDirect ? "phone" : "hash"} size={18} color={colors.highlight} />
            <Text accessibilityRole="header" numberOfLines={1} style={s.heading}>{title}</Text>
            {!!composer && <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Nhắn tin hoặc gửi tệp vào kênh")}
              accessibilityState={{ expanded: composerOpen }} onPress={() => setComposerOpen(!composerOpen)} style={s.close}>
              <Icon name="message-square" color={composerOpen ? colors.highlight : colors.onWorkspace} />
            </Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Đóng cuộc gọi")} onPress={onLeave} style={s.close}>
              <Icon name="x" color={colors.onWorkspace} />
            </Pressable>
          </View>
          {error || retrying ? (
            <ScrollView style={s.media} contentContainerStyle={s.errorArea} keyboardShouldPersistTaps="handled">
              <View style={s.errorCard}>
                {retrying ? <ActivityIndicator color={colors.highlight} /> : <Icon name="alert-circle" size={25} color={colors.highlight} />}
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.errorTitle}>{retrying ? uiCopy("Đang mở lại phòng…") : uiCopy("Cuộc gọi bị gián đoạn")}</Text>
                {!retrying && <Text style={s.errorCopy}>{error}</Text>}
                {!retrying && !audioError && <Button label={uiCopy("Thử kết nối lại")} icon="refresh-cw" onPress={onRetry} />}
                <Button label={isDirect ? t("Về cuộc trò chuyện", "Back to conversation") : uiCopy("Về kênh chat")} secondary onPress={onLeave} />
              </View>
            </ScrollView>
          ) : audioReady ? (
            <LiveKitRoom key={attempt} serverUrl={url} token={token} audio={false} video={false}
              onConnected={onConnected} onDisconnected={onDisconnected} onError={onConnectionError}>
              <CallMedia isDirect={isDirect} composer={composerOpen ? composer : null} onConnectionChange={onConnectionChange} onLeave={onLeave} />
            </LiveKitRoom>
          ) : <View style={s.preparation}><ActivityIndicator color={colors.highlight} /><Text style={s.status} accessibilityLiveRegion="polite">{uiCopy("Đang chuẩn bị âm thanh…")}</Text></View>}
        </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </DialogModal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.workspace },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8 },
  heading: { flex: 1, fontSize: 21, fontFamily: displayFont, fontWeight: "800", letterSpacing: -0.3, color: colors.onWorkspace },
  close: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  status: { color: colors.onWorkspaceMuted, fontSize: 13, paddingHorizontal: 16, paddingVertical: 7 },
  media: { flex: 1 },
  preparation: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  errorArea: { flexGrow: 1, justifyContent: "center", padding: 16 },
  errorCard: { width: "100%", maxWidth: 420, alignSelf: "center", backgroundColor: colors.workspaceRaised, borderRadius: 16, padding: 16, gap: 10 },
  errorTitle: { color: colors.onWorkspace, fontSize: 19, fontWeight: "800" },
  errorCopy: { color: colors.onWorkspaceMuted, fontSize: 15, lineHeight: 22 },
  mediaContent: { gap: 10, padding: 12 },
  participants: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "49%", aspectRatio: 1.2, minHeight: 128, borderRadius: 13, overflow: "hidden", backgroundColor: colors.workspaceRaised, alignItems: "center", justifyContent: "center" },
  shareTile: { width: "100%", aspectRatio: 1.55, borderRadius: 13, overflow: "hidden", backgroundColor: "#0B1120" },
  // The legacy Android renderer needs explicit dimensions for the native RTC surface.
  video: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  tileName: { position: "absolute", bottom: 7, left: 7, right: 7, color: colors.onWorkspace, fontSize: 12, fontWeight: "700", padding: 4, backgroundColor: "rgba(17, 24, 39, 0.78)" },
  shareName: { position: "absolute", bottom: 8, left: 10, color: colors.onWorkspace, backgroundColor: "rgba(17, 24, 39, 0.78)", padding: 5 },
  initial: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.workspaceBorder, alignItems: "center", justifyContent: "center" },
  initialText: { fontSize: 19, fontWeight: "800", color: colors.onWorkspace },
  controls: { flexDirection: "row", gap: 6, paddingHorizontal: 10, paddingVertical: 9 },
  control: { flex: 1, minHeight: 66, gap: 5, borderRadius: 12, backgroundColor: colors.workspaceRaised, alignItems: "center", justifyContent: "center", padding: 4 },
  controlActive: { backgroundColor: colors.highlight },
  controlLabel: { fontSize: 11, fontWeight: "700", color: colors.onWorkspace, textAlign: "center" },
  controlLabelActive: { color: colors.workspace },
  leave: { backgroundColor: colors.dangerDark },
  faded: { opacity: 0.62 },
});
