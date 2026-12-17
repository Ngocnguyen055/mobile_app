import { translateSystemCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, NativeModules, Platform, Pressable } from "react-native";
import { requestChannelCall } from "../../services/api/chat.ts";
import { API_URL, ApiError } from "../../services/api/client.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import type { ProjectCallRoomProps } from "./ProjectCallRoom.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

class CallAddressError extends Error {}

export default function ProjectCallButton({ channelId, channelName, composer }: {
  channelId: string;
  channelName: string;
  composer: ReactNode;
}) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { language } = useLanguage();
  const [joining, setJoining] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [session, setSession] = useState<{
    View: ComponentType<ProjectCallRoomProps>;
    url: string;
    token: string;
    attempt: number;
  } | null>(null);
  const active = useRef(false);
  const pending = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const join = async (retry = false) => {
    if (pending.current) return;
    const requestId = ++generation.current;
    const isCurrent = () => active.current && requestId === generation.current;
    pending.current = true;
    setJoining(true);
    setRetryError("");
    Keyboard.dismiss();
    try {
      if (!NativeModules.LivekitReactNativeModule) {
        showDialog(uiCopy("Cần bản Android có hỗ trợ gọi"), uiCopy("Hãy cài bản DayMate có hỗ trợ gọi, video và chia sẻ màn hình."));
        return;
      }
      const credentials = await requestChannelCall(channelId);
      const host = credentials.url.match(/^wss?:\/\/([^:/?#]+)/i)?.[1]?.toLowerCase();
      const androidModel = Platform.OS === "android" ? `${Platform.constants.Model} ${Platform.constants.Fingerprint}` : "";
      const fixedAddress = host === "localhost" || host === "127.0.0.1";
      // Developers can forward API and LiveKit signaling over USB. Media uses ICE.
      const usbDevelopment = __DEV__ && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(API_URL);
      const emulatorAddressOnDevice = host === "10.0.2.2" && !/sdk_gphone|generic|emulator/i.test(androidModel);
      if (Platform.OS === "android" && ((fixedAddress && !usbDevelopment) || emulatorAddressOnDevice))
        throw new CallAddressError(uiCopy("Cuộc gọi đang dùng địa chỉ dành cho giả lập hoặc máy tính. Để gọi từ điện thoại và tablet, dùng LiveKit qua mạng nội bộ hoặc máy chủ WSS."));
      const { default: Room } = await import("./ProjectCallRoom.tsx");
      if (isCurrent()) setSession({ ...credentials, View: Room, attempt: requestId });
    } catch (cause) {
      if (!isCurrent()) return;
      const apiError = cause instanceof ApiError ? translateSystemCopy(language, cause.message) : "";
      const message = cause instanceof ApiError
        ? (cause.status === 503 ? uiCopy("{0} Nếu đang chạy local, kiểm tra cấu hình LiveKit trên API.", apiError) : apiError)
        : cause instanceof CallAddressError
          ? cause.message
          : uiCopy("DayMate chưa mở được phòng gọi. Kiểm tra kết nối với máy chủ DayMate rồi thử lại.");
      if (retry) setRetryError(message);
      else showDialog(uiCopy("Chưa mở được phòng gọi"), message, [
        { text: uiCopy("Về kênh"), style: "cancel" },
        { text: uiCopy("Thử lại"), onPress: () => void join() },
      ]);
    } finally {
      if (isCurrent()) {
        pending.current = false;
        setJoining(false);
      }
    }
  };
  const leave = () => {
    generation.current += 1;
    pending.current = false;
    setJoining(false);
    setSession(null);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={joining ? uiCopy("Đang mở phòng gọi") : uiCopy("Vào phòng gọi của kênh")}
        accessibilityState={{ busy: joining }} disabled={joining} onPress={() => void join()}
        style={groupStyles.headerButton}>
        {joining ? <ActivityIndicator size="small" color={colors.primaryDark} /> : <Icon name="video" size={19} color={colors.primaryDark} />}
      </Pressable>
      {session && <session.View channelName={channelName} url={session.url} token={session.token}
        attempt={session.attempt} retrying={joining} retryError={retryError}
        composer={composer} onRetry={() => void join(true)} onLeave={leave} />}
    </>
  );
}
