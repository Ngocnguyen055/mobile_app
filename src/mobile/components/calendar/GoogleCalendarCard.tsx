import { Alert, Text, View } from "react-native";
import type { useGoogleCalendar } from "../../hooks/useGoogleCalendar.ts";
import { styles } from "../../styles/app.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";

export default function GoogleCalendarCard({
  googleCalendar,
}: {
  googleCalendar: ReturnType<typeof useGoogleCalendar>;
}) {
  const { status, busy, error, refresh, connect, sync, disconnect } = googleCalendar;
  const issue = error || status?.issue;
  return (
    <View style={styles.sectionCard}>
      <View style={styles.accountSectionHeader}>
        <Icon name="calendar" size={18} color={colors.primaryDark} />
        <Text accessibilityRole="header" style={styles.heading}>Google Calendar</Text>
      </View>
      <Text style={styles.subtitle}>
        DayMate tự đồng bộ khi máy chủ đang chạy. Bạn có thể sửa sự kiện cá nhân đã liên kết từ lịch DayMate trên Google. Công việc được giao vẫn được quản lý trong DayMate.
      </Text>
      {issue && <Text style={styles.error} accessibilityLiveRegion="polite">{issue}</Text>}
      {status?.tasksIssue && <Text style={styles.error} accessibilityLiveRegion="polite">{status.tasksIssue}</Text>}
      {!status && (
        error
          ? <Button label="Tải lại trạng thái" onPress={refresh} disabled={busy} secondary />
          : <Text style={styles.subtitle}>Đang tải trạng thái…</Text>
      )}
      {status && !status.configured && (
        <Text style={styles.subtitle}>Máy chủ chưa bật tích hợp Google Calendar.</Text>
      )}
      {status?.configured && (!status.connected || status.requiresReconnect) && (
        <Button
          label={status.requiresReconnect ? "Kết nối lại Google Calendar" : "Kết nối Google Calendar"}
          onPress={() => connect()}
          disabled={busy || status.syncing}
        />
      )}
      {status?.configured && status.connected && (
        <>
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">
            {status.requiresReconnect ? "Cần cấp lại quyền Google"
              : status.syncing ? "Đang đồng bộ…"
              : status.pending ? "Đang chờ đồng bộ…"
              : status.lastSyncedAt ? `Đồng bộ lần cuối ${formatViDateTime(status.lastSyncedAt)}`
              : "Đã kết nối Google Calendar"}
          </Text>
          {!status.requiresReconnect && <Text style={styles.subtitle}>
            {status.primaryGranted
              ? status.primaryWritable
                ? "Có thể sửa hoặc xóa sự kiện do bạn tổ chức trên lịch Google chính ngay trong DayMate."
                : "Sự kiện trên lịch Google chính xuất hiện ở Lịch → Tất cả hoặc Cá nhân. Bạn có thể cấp quyền chỉnh sửa riêng."
              : "Cấp quyền xem để các sự kiện từ lịch chính Google xuất hiện trong DayMate."}
          </Text>}
          {!status.primaryGranted && !status.requiresReconnect && (
            <Button
              label="Cho phép xem lịch Google chính"
              onPress={() => connect()}
              disabled={busy || status.syncing}
              secondary
            />
          )}
          {!status.primaryWritable && !status.requiresReconnect && (
            <Button label="Cho phép sửa lịch Google chính" onPress={() => connect(true)}
              disabled={busy || status.syncing} secondary />
          )}
          {!status.requiresReconnect && (status.tasksGranted
            ? <Text style={styles.subtitle}>Nhiệm vụ có ngày từ Google Tasks xuất hiện trong Lịch.</Text>
            : <Button label="Cho phép xem Google Tasks" onPress={() => connect(status.primaryWritable, true)}
              disabled={busy || status.syncing} secondary />)}
          {!status.requiresReconnect && (
            <Button
              label="Đồng bộ ngay"
              onPress={sync}
              disabled={busy || status.syncing || status.pending}
            />
          )}
          <Button
            label="Ngắt kết nối"
            onPress={() => Alert.alert("Ngắt kết nối Google Calendar?", "DayMate sẽ dừng đồng bộ. Những mục đã xuất vẫn có trên Google Calendar.", [
              { text: "Hủy", style: "cancel" },
              { text: "Ngắt kết nối", style: "destructive", onPress: () => void disconnect() },
            ])}
            disabled={busy || status.syncing}
            secondary
          />
        </>
      )}
    </View>
  );
}
