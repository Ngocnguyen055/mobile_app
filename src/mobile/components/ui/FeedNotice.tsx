import { useUiCopy } from "../../services/language.ts";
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
  const uiCopy = useUiCopy();
  if (status.failed) {
    return (
      <EmptyState
        icon="alert-circle"
        title={uiCopy("Chưa tải được ") + subject}
        description={status.ready ? uiCopy("Đang hiển thị dữ liệu đã tải gần nhất.") : uiCopy("Kiểm tra kết nối rồi thử lại.")}
        action={{ label: uiCopy("Thử lại"), onPress: onRetry }}
      />
    );
  }
  if (status.ready) return null;
  return (
    <View style={styles.emptyCard} accessibilityState={{ busy: true }}>
      <ActivityIndicator color={colors.primary} />
      <Text accessibilityLiveRegion="polite" style={styles.muted}>{uiCopy("Đang tải") + " "}{subject}…</Text>
    </View>
  );
}
