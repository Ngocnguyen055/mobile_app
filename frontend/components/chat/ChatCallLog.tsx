import { Text, View } from "react-native";
import type { ChatCallInfo } from "../../../shared/channelCall.ts";
import { useLanguage } from "../../services/language.ts";
import { styles } from "../../styles/app.ts";
import { groupStyles } from "../../styles/projectChat.ts";
import { colors } from "../../styles/theme.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import Icon from "../ui/Icon.tsx";

export default function ChatCallLog({ call, timestamp, outgoing }: {
  call: ChatCallInfo;
  timestamp: number;
  outgoing: boolean;
}) {
  const { t } = useLanguage();
  const direct = call.kind === "direct";
  const startedAt = direct ? call.answeredAt ?? timestamp : timestamp;
  const seconds = Math.max(0, Math.floor(((call.endedAt ?? startedAt) - startedAt) / 1000));
  const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const time = formatViDateTime(timestamp);
  let status = t("Đang diễn ra", "In progress");
  if (direct && !call.answeredAt) {
    status = call.endedAt
      ? outgoing ? t("Không có người nghe", "No answer") : t("Cuộc gọi nhỡ", "Missed call")
      : t("Đang đổ chuông", "Ringing");
  } else if (call.endedAt) {
    status = `${t("Đã kết thúc", "Ended")} · ${duration}`;
  }
  return (
    <View style={groupStyles.callLog}>
      <Icon name={direct ? "phone" : "video"} color={colors.primaryDark} size={17} />
      <View style={groupStyles.callLogText}>
        <Text style={styles.strong}>{direct ? t("Cuộc gọi", "Call") : t("Cuộc gọi nhóm", "Group call")}</Text>
        <Text style={styles.messageMeta}>{call.callerName} · {direct ? time : time.slice(-5)} · {status}</Text>
      </View>
    </View>
  );
}
