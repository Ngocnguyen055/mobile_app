import { ActivityIndicator, Text, View } from "react-native";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import type { FeedStatus } from "../../types/index.ts";
import EmptyState from "./EmptyState.tsx";

export default function FeedNotice({ subject, status, onRetry }: {
  subject: string;
  status: FeedStatus;
  onRetry: () => void;
}) {
  if (status.failed) {
    return (
      <EmptyState
        icon="alert-circle"
        title={"Chưa tải được " + subject}
        description={status.ready ? "Đang hiển thị dữ liệu đã tải gần nhất." : "Kiểm tra kết nối rồi thử lại."}
        action={{ label: "Thử lại", onPress: onRetry }}
      />
    );
  }
  if (status.ready) return null;
  return (
    <View style={styles.emptyCard} accessibilityState={{ busy: true }}>
      <ActivityIndicator color={colors.primary} />
      <Text accessibilityLiveRegion="polite" style={styles.muted}>Đang tải {subject}…</Text>
    </View>
  );
}
