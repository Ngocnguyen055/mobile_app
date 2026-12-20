import { translateSystemCopy, useLanguage, useUiCopy } from "../../services/language.ts";
import { Text, View } from "react-native";
import type { useGoogleCalendar } from "../../hooks/useGoogleCalendar.ts";
import { styles } from "../../styles/app.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import Button from "../ui/Button.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

export default function GoogleCalendarCard({
  googleCalendar,
}: {
  googleCalendar: ReturnType<typeof useGoogleCalendar>;
}) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const { language, t } = useLanguage();
  const { status, busy, error, refresh, connect, sync, disconnect } = googleCalendar;
  const issue = error || status?.issue;
  return (
    <View style={styles.sectionCard}>
      <View style={styles.accountSectionHeader}>
        <Icon name="calendar" size={18} color={colors.primaryDark} />
        <Text accessibilityRole="header" style={styles.heading}>Google Calendar</Text>
      </View>
      {status?.connected && <View style={{ gap: 4 }}>
        <Text style={styles.subtitle}>{t("Tài khoản Google đã liên kết", "Linked Google account")}</Text>
        {status.accountEmail
          ? <Text selectable style={{ fontSize: 16, color: colors.primaryDark, fontWeight: "600" }}>{status.accountEmail}</Text>
          : <Text style={styles.subtitle}>{t("Chưa có email đã xác minh. Hãy kết nối lại và chọn đúng tài khoản Google.",
            "No verified email yet. Reconnect and select the correct Google account.")}</Text>}
        {!status.accountEmail && !status.requiresReconnect && <Button secondary disabled={busy || status.syncing}
          label={t("Kết nối lại để hiện email", "Reconnect to show email")} onPress={() => connect()} />}
      </View>}
      <Text style={styles.subtitle}>{uiCopy("DayMate tự đồng bộ khi máy chủ đang chạy. Bạn có thể sửa sự kiện cá nhân đã liên kết từ lịch DayMate trên Google. Công việc được giao vẫn được quản lý trong DayMate.")}
      </Text>
      {issue && <Text style={styles.error} accessibilityLiveRegion="polite">{translateSystemCopy(language, issue)}</Text>}
      {status?.tasksIssue && <Text style={styles.error} accessibilityLiveRegion="polite">{translateSystemCopy(language, status.tasksIssue)}</Text>}
      {!status && (
        error
          ? <Button label={uiCopy("Tải lại trạng thái")} onPress={refresh} disabled={busy} secondary />
          : <Text style={styles.subtitle}>{uiCopy("Đang tải trạng thái…")}</Text>
      )}
      {status && !status.configured && (
        <Text style={styles.subtitle}>{uiCopy("Máy chủ chưa bật tích hợp Google Calendar.")}</Text>
      )}
      {status?.configured && (!status.connected || status.requiresReconnect) && (
        <Button
          label={status.requiresReconnect ? uiCopy("Kết nối lại Google Calendar") : uiCopy("Kết nối Google Calendar")}
          onPress={() => connect()}
          disabled={busy || status.syncing}
        />
      )}
      {status?.configured && status.connected && (
        <>
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">
            {status.requiresReconnect ? uiCopy("Cần cấp lại quyền Google")
              : status.syncing ? uiCopy("Đang đồng bộ…")
              : status.pending ? uiCopy("Đang chờ đồng bộ…")
              : status.lastSyncedAt ? uiCopy("Đồng bộ lần cuối {0}", formatViDateTime(status.lastSyncedAt))
              : uiCopy("Đã kết nối Google Calendar")}
          </Text>
          {!status.requiresReconnect && <Text style={styles.subtitle}>
            {status.primaryGranted
              ? status.primaryWritable
                ? uiCopy("Có thể sửa hoặc xóa sự kiện do bạn tổ chức trên lịch Google chính ngay trong DayMate.")
                : uiCopy("Sự kiện trên lịch Google chính xuất hiện ở Lịch → Tất cả hoặc Cá nhân. Bạn có thể cấp quyền chỉnh sửa riêng.")
              : uiCopy("Cấp quyền xem để các sự kiện từ lịch chính Google xuất hiện trong DayMate.")}
          </Text>}
          {!status.primaryGranted && !status.requiresReconnect && (
            <Button
              label={uiCopy("Cho phép xem lịch Google chính")}
              onPress={() => connect()}
              disabled={busy || status.syncing}
              secondary
            />
          )}
          {!status.primaryWritable && !status.requiresReconnect && (
            <Button label={uiCopy("Cho phép sửa lịch Google chính")} onPress={() => connect(true)}
              disabled={busy || status.syncing} secondary />
          )}
          {!status.requiresReconnect && (status.tasksGranted
            ? <Text style={styles.subtitle}>{uiCopy("Nhiệm vụ có ngày từ Google Tasks xuất hiện trong Lịch.")}</Text>
            : <Button label={uiCopy("Cho phép xem Google Tasks")} onPress={() => connect(status.primaryWritable, true)}
              disabled={busy || status.syncing} secondary />)}
          {!status.requiresReconnect && (
            <Button
              label={uiCopy("Đồng bộ ngay")}
              onPress={sync}
              disabled={busy || status.syncing || status.pending}
            />
          )}
          <Button
            label={uiCopy("Ngắt kết nối")}
            onPress={() => showDialog(uiCopy("Ngắt kết nối Google Calendar?"), (status.accountEmail ? status.accountEmail + "\n" : "") + uiCopy("DayMate sẽ dừng đồng bộ. Những mục đã xuất vẫn có trên Google Calendar."), [
              { text: uiCopy("Hủy"), style: "cancel" },
              { text: uiCopy("Ngắt kết nối"), style: "destructive", onPress: () => void disconnect() },
            ])}
            disabled={busy || status.syncing}
            secondary
          />
        </>
      )}
    </View>
  );
}
