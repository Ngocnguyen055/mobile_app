import * as Crypto from "expo-crypto";
import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ActivityIndicator, AppState, Keyboard, NativeModules, Platform, Pressable, Text, Vibration, View } from "react-native";
import { channelCallHeartbeatMs, channelCallRingMs } from "../../../shared/channelCall.ts";
import { projectChannelLabel, type StoredMessage } from "../../domain/chat.ts";
import { incomingCallQueue } from "../../domain/chatAlerts.ts";
import { leaveChatCall, requestChatCall, updateChatCallPresence, type CallConversation } from "../../services/api/chat.ts";
import { API_URL, ApiError } from "../../services/api/client.ts";
import { translateSystemCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors } from "../../styles/theme.ts";
import DialogCard from "../ui/DialogCard.tsx";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";
import Icon from "../ui/Icon.tsx";
import type { ProjectCallRoomProps } from "./ProjectCallRoom.tsx";

class CallAddressError extends Error {}

type CallTarget = CallConversation & {
  name: string;
  callId?: string;
  projectId?: string;
};
type Presence = {
  conversation: CallConversation;
  participantId: string;
  callId?: string;
  updating: boolean;
  registered?: boolean;
};

const ChatCalls = createContext<{ joining: boolean; obscuresChat: boolean; join: (target: CallTarget) => void } | null>(null);

export function useCallObscuresChat() {
  return useContext(ChatCalls)?.obscuresChat ?? false;
}

export function ChatCallProvider({ userId, messages, blockedUserIds, channelId, composer, onOpenChannel, onOpenDirect, children }: {
  userId: string;
  messages: readonly StoredMessage[];
  blockedUserIds: readonly string[];
  channelId?: string;
  composer: ReactNode;
  onOpenChannel: (projectId: string, channelId: string) => Promise<void>;
  onOpenDirect: (peerId: string) => Promise<void>;
  children: ReactNode;
}) {
  const uiCopy = useUiCopy();
  const { language, t } = useLanguage();
  const { show: showDialog } = useDialog();
  const [joining, setJoining] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [connected, setConnected] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const [session, setSession] = useState<{
    View: ComponentType<ProjectCallRoomProps>;
    target: CallTarget;
    url: string;
    token: string;
    attempt: number;
  } | null>(null);
  const active = useRef(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const presence = useRef<Presence | null>(null);
  const presentedInvite = useRef<string | undefined>(undefined);

  const releasePresence = (current: Presence) => {
    void leaveChatCall(current.conversation, current.participantId, current.callId).catch(() => {
      // The server closes the call after the presence lease expires.
    });
  };
  useEffect(() => {
    active.current = true;
    const listener = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => {
      active.current = false;
      generation.current += 1;
      listener.remove();
      const current = presence.current;
      presence.current = null;
      if (current) releasePresence(current);
    };
  }, []);

  const leave = () => {
    generation.current += 1;
    pending.current = false;
    const current = presence.current;
    presence.current = null;
    if (current) releasePresence(current);
    setJoining(false);
    setConnected(false);
    setSession(null);
  };

  const join = async (target: CallTarget, retry = false) => {
    if (pending.current || (!retry && (session || presence.current))) return;
    const attempt = ++generation.current;
    const isCurrent = () => active.current && attempt === generation.current;
    pending.current = true;
    setJoining(true);
    setConnected(false);
    setRetryError("");
    Keyboard.dismiss();
    try {
      if (!NativeModules.LivekitReactNativeModule) {
        showDialog(uiCopy("Cần bản Android có hỗ trợ gọi"), uiCopy("Hãy cài bản DayMate có hỗ trợ gọi, video và chia sẻ màn hình."));
        return;
      }
      const current = presence.current;
      const callId = current?.callId ?? target.callId;
      const credentials = await requestChatCall(target, callId);
      const host = credentials.url.match(/^wss?:\/\/([^:/?#]+)/i)?.[1]?.toLowerCase();
      const androidModel = Platform.OS === "android" ? `${Platform.constants.Model} ${Platform.constants.Fingerprint}` : "";
      const fixedAddress = host === "localhost" || host === "127.0.0.1";
      // Developers can forward API and LiveKit signaling over USB. Media uses ICE.
      const usbDevelopment = __DEV__ && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(API_URL);
      const emulatorAddressOnDevice = host === "10.0.2.2" && !/sdk_gphone|generic|emulator/i.test(androidModel);
      if (Platform.OS === "android" && ((fixedAddress && !usbDevelopment) || emulatorAddressOnDevice))
        throw new CallAddressError(uiCopy("Cuộc gọi đang dùng địa chỉ dành cho giả lập hoặc máy tính. Để gọi từ điện thoại và tablet, dùng LiveKit qua mạng nội bộ hoặc máy chủ WSS."));
      const { default: Room } = await import("./ProjectCallRoom.tsx");
      if (!isCurrent()) return;
      if (target.callId && !retry) {
        if (target.kind === "direct") await onOpenDirect(target.peerId);
        else if (target.projectId) await onOpenChannel(target.projectId, target.channelId);
      }
      if (!isCurrent()) return;
      presence.current = current ?? { conversation: target, participantId: Crypto.randomUUID(), callId, updating: false };
      setSession({ ...credentials, View: Room, attempt, target });
    } catch (cause) {
      if (!isCurrent()) return;
      const apiError = cause instanceof ApiError
        ? cause.code === "CALL_ENDED" ? t("Cuộc gọi đã kết thúc.", "This call has ended.") : translateSystemCopy(language, cause.message)
        : "";
      const message = cause instanceof ApiError
        ? (cause.status === 503 ? uiCopy("{0} Nếu đang chạy local, kiểm tra cấu hình LiveKit trên API.", apiError) : apiError)
        : cause instanceof CallAddressError
          ? cause.message
          : uiCopy("DayMate chưa mở được phòng gọi. Kiểm tra kết nối với máy chủ DayMate rồi thử lại.");
      if (retry) setRetryError(message);
      else showDialog(uiCopy("Chưa mở được phòng gọi"), message, [
        { text: uiCopy("Đóng"), style: "cancel" },
        ...(cause instanceof ApiError && cause.code === "CALL_ENDED" ? [] :
          [{ text: uiCopy("Thử lại"), onPress: () => void join(target) }]),
      ]);
    } finally {
      if (isCurrent()) {
        pending.current = false;
        setJoining(false);
      }
    }
  };

  useEffect(() => {
    const current = presence.current;
    if (!connected || !session || !current) return;
    const update = async () => {
      if (presence.current !== current || current.updating) return;
      current.updating = true;
      try {
        const { callId } = await updateChatCallPresence(current.conversation, current.participantId, current.callId);
        current.callId = callId;
        current.registered = true;
        if (presence.current !== current) releasePresence(current);
      } catch (cause) {
        if (presence.current !== current) return;
        if (cause instanceof ApiError && cause.code === "CALL_ENDED" && current.registered) {
          // An expired history lease must not disconnect an ongoing LiveKit session.
          presence.current = null;
          return;
        }
        if (cause instanceof ApiError && (cause.code === "CALL_ENDED" || cause.code === "CALL_UNAVAILABLE" || cause.status === 403 || cause.status === 423)) {
          leave();
          showDialog(uiCopy("Cuộc gọi"), cause.code === "CALL_ENDED"
            ? t("Cuộc gọi đã kết thúc.", "This call has ended.")
            : translateSystemCopy(language, cause.message));
        }
        // A temporary transport failure can recover on the next heartbeat.
      } finally {
        current.updating = false;
      }
    };
    void update();
    const timer = setInterval(() => void update(), channelCallHeartbeatMs);
    return () => clearInterval(timer);
  }, [connected, session?.attempt]);

  const queue = foreground && !session && !joining ? incomingCallQueue(messages, {
    userId, dismissed, blockedUserIds, presentedId: presentedInvite.current,
  }) : [];
  const incoming = queue[0];
  const dismiss = (id: string) => setDismissed((current) => new Set([...current, id]));
  useEffect(() => {
    if (!incoming) return;
    presentedInvite.current = incoming.messageId;
    Keyboard.dismiss();
    Vibration.vibrate([0, 450, 850, 450, 1400], true);
    const timer = setTimeout(() => dismiss(incoming.messageId), Math.max(0, incoming.timestamp + channelCallRingMs - Date.now()));
    return () => { clearTimeout(timer); Vibration.cancel(); };
  }, [incoming?.messageId]);

  let target: CallTarget | undefined;
  let caller = incoming?.call.callerName ?? "";
  if (incoming?.call.kind === "direct") {
    target = { kind: "direct", peerId: incoming.senderId, name: caller, callId: incoming.messageId };
  } else if (incoming?.groupId && incoming.call) {
    const { channelName, isDefaultChannel, projectId, projectName } = incoming.call;
    const name = projectChannelLabel({ name: channelName, isDefault: isDefaultChannel }, language);
    caller = `${caller} · ${projectName} / #${name}`;
    target = { kind: "group", channelId: incoming.groupId, name, callId: incoming.messageId, projectId };
  }

  return (
    <ChatCalls.Provider value={{ joining, obscuresChat: !!(session || incoming), join: (target) => void join(target) }}>
      {children}
      {incoming && target && <DialogModal transparent animationType="fade" onRequestClose={() => dismiss(incoming.messageId)}>
        <View style={groupStyles.modalOverlay}>
          <DialogCard title={target.kind === "direct" ? t("Cuộc gọi đến", "Incoming call") : t("Cuộc gọi nhóm đến", "Incoming group call")}
            icon={target.kind === "direct" ? "phone" : "video"} message={caller}
            actions={[
              { text: t("Bỏ qua", "Dismiss"), style: "cancel", onPress: () => dismiss(incoming.messageId) },
              { text: target.kind === "direct" ? t("Nghe máy", "Answer") : t("Tham gia", "Join"), onPress: () => {
                dismiss(incoming.messageId);
                if (target) void join(target);
              } },
            ]}>
            {queue.length > 1 && <Text style={groupStyles.channelSubtitle}>
              {t(`Còn ${queue.length - 1} cuộc gọi đang chờ`, `${queue.length - 1} more calls waiting`)}
            </Text>}
          </DialogCard>
        </View>
      </DialogModal>}
      {session && <session.View title={session.target.name} isDirect={session.target.kind === "direct"} url={session.url} token={session.token}
        attempt={session.attempt} retrying={joining} retryError={retryError}
        composer={session.target.kind === "group" && channelId === session.target.channelId ? composer : null}
        onConnectionChange={setConnected} onRetry={() => void join(session.target, true)} onLeave={leave} />}
    </ChatCalls.Provider>
  );
}

export default function ChatCallButton({ target }: { target: CallTarget }) {
  const call = useContext(ChatCalls);
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  if (!call) return null;
  const direct = target.kind === "direct";
  const label = direct ? t(`Gọi cho ${target.name}`, `Call ${target.name}`) : uiCopy("Vào phòng gọi của kênh");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={call.joining ? uiCopy("Đang mở phòng gọi") : label}
      accessibilityState={{ busy: call.joining, disabled: call.joining }} disabled={call.joining} onPress={() => call.join(target)}
      style={groupStyles.headerButton}>
      {call.joining ? <ActivityIndicator size="small" color={colors.primaryDark} /> : <Icon name={direct ? "phone" : "video"} size={19} color={colors.primaryDark} />}
    </Pressable>
  );
}
