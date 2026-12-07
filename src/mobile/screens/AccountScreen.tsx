import { useState, type ReactNode } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import config from "../app.json";
import GoogleCalendarCard from "../components/calendar/GoogleCalendarCard.tsx";
import Icon, { type IconName } from "../components/ui/Icon.tsx";
import ReminderSelect from "../components/ui/ReminderSelect.tsx";
import type { useGoogleCalendar } from "../hooks/useGoogleCalendar.ts";
import type { useReminders } from "../hooks/useReminders.ts";
import { calendarModeOptions, startViewOptions, type AppPreferences } from "../services/appPreferences.ts";
import { styles } from "../styles/app.ts";
import { colors } from "../styles/theme.ts";
import type { User } from "../types/api.ts";

export const accountPageTitles = {
  home: "Cá nhân",
  settings: "Cài đặt",
  reminders: "Thông báo và lời nhắc",
  preferences: "Lịch và khởi động",
  integrations: "Kết nối lịch",
  help: "Trợ giúp",
} as const;

export type AccountPage = keyof typeof accountPageTitles;

type Props = {
  user: User;
  page: AccountPage;
  preferences: AppPreferences;
  reminders: ReturnType<typeof useReminders>;
  googleCalendar: ReturnType<typeof useGoogleCalendar>;
  hasUnreadNotifications: boolean;
  onOpenPage: (page: AccountPage) => void;
  onOpenInbox: () => void;
  onOpenDeviceSettings: () => void;
  onPreferenceChange: <Key extends keyof AppPreferences>(key: Key, value: AppPreferences[Key]) => void;
  runAction: (action: () => Promise<unknown>) => void;
  onLogout: () => void;
};

function Section({ title, children, choices }: { title: string; children: ReactNode; choices?: boolean }) {
  return (
    <View style={styles.preferenceSection}>
      <Text accessibilityRole="header" style={styles.preferenceHeading}>{title}</Text>
      <View style={styles.preferenceGroup} accessibilityRole={choices ? "radiogroup" : undefined}
        accessibilityLabel={choices ? title : undefined}>{children}</View>
    </View>
  );
}

function Row({ title, detail, icon, onPress, divided, destructive, checked, expanded }: {
  title: string;
  detail?: string;
  icon?: IconName;
  onPress: () => void;
  divided?: boolean;
  destructive?: boolean;
  checked?: boolean;
  expanded?: boolean;
}) {
  const trailing = checked !== undefined ? (checked ? "check" : undefined)
    : expanded !== undefined ? (expanded ? "chevron-up" : "chevron-down")
    : destructive ? undefined : "chevron-right";
  return (
    <Pressable
      accessibilityRole={checked !== undefined ? "radio" : "button"}
      accessibilityState={{ checked, expanded }}
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.preferenceRow, divided && styles.preferenceRowDivider,
        checked && styles.preferenceRowActive, pressed && styles.preferenceRowPressed]}
    >
      {icon && <View style={styles.preferenceIcon}>
        <Icon name={icon} size={19} color={destructive ? colors.dangerDark : colors.textSoft} />
      </View>}
      <View style={styles.preferenceCopy}>
        <Text style={[styles.preferenceTitle, destructive && styles.preferenceDanger]}>{title}</Text>
        {detail && <Text style={styles.preferenceDetail}>{detail}</Text>}
      </View>
      {trailing && <Icon name={trailing} size={19} color={checked ? colors.accent : colors.textSoft} />}
    </Pressable>
  );
}

const helpTopics = [
  ["Đặt deadline cho cả nhóm", "Mở dự án, chọn Lịch → Thêm mục → Mốc deadline. Người có quyền quản lý công việc có thể đặt giờ hạn chót và thời điểm nhắc cho nhóm."],
  ["Tìm công việc được giao", "Vào Việc của tôi để thấy các công việc được giao từ nhiều dự án. Mở một việc để xem chi tiết và cập nhật trạng thái nếu bạn được phân công."],
  ["Tìm kênh trao đổi và tài liệu", "Vào Dự án → Trao đổi để mở kênh của nhóm. Bài viết và tệp đính kèm nằm ở Thảo luận. Bạn có thể mở Thảo luận từ menu của dự án hoặc màn Tổng quan."],
  ["Kiểm tra lời nhắc trên điện thoại", "Vào Cài đặt → Thông báo và lời nhắc để kiểm tra quyền thiết bị. Những cập nhật từ dự án cũng xuất hiện trong hộp Thông báo của DayMate."],
] as const;

function Help() {
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  return (
    <>
      <Section title="Câu hỏi thường gặp">
        {helpTopics.map(([question, answer], index) => (
          <View key={question}>
            <Row title={question} divided={index > 0} expanded={openTopic === question}
              onPress={() => setOpenTopic(openTopic === question ? null : question)} />
            {openTopic === question && <Text style={styles.preferenceAnswer}>{answer}</Text>}
          </View>
        ))}
      </Section>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}><Icon name="check" color={colors.accent} size={24} /></View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>DayMate</Text>
          <Text style={styles.profileEmail}>Phiên bản {config.expo.version}</Text>
        </View>
      </View>
    </>
  );
}

export default function AccountScreen({ user, page, preferences, reminders, googleCalendar,
  hasUnreadNotifications, onOpenPage, onOpenInbox, onOpenDeviceSettings, onPreferenceChange, runAction, onLogout }: Props) {
  if (page === "integrations") return <GoogleCalendarCard googleCalendar={googleCalendar} />;
  if (page === "help") return <Help />;
  if (page === "settings") return (
    <Section title="Tùy chọn ứng dụng">
      <Row icon="bell" title={accountPageTitles.reminders} detail="Quyền thiết bị và thời gian báo trước" onPress={() => onOpenPage("reminders")} />
      <Row icon="sliders" title={accountPageTitles.preferences} detail="Màn mở đầu và kiểu xem lịch" onPress={() => onOpenPage("preferences")} divided />
      <Row icon="link-2" title="Google Calendar" detail="Quản lý đồng bộ lịch cá nhân" onPress={() => onOpenPage("integrations")} divided />
    </Section>
  );
  if (page === "preferences") return (
    <>
      <Section title="Mở DayMate tại" choices>
        {startViewOptions.map(([value, label], index) => (
          <Row key={value} title={label} checked={preferences.startView === value} divided={index > 0}
            onPress={() => onPreferenceChange("startView", value)} />
        ))}
      </Section>
      <Section title="Kiểu xem mặc định của Lịch" choices>
        {calendarModeOptions.map(([value, label], index) => (
          <Row key={value} title={label} checked={preferences.calendarMode === value} divided={index > 0}
            onPress={() => onPreferenceChange("calendarMode", value)} />
        ))}
      </Section>
      <Text style={styles.preferenceHint}>DayMate lưu các tùy chọn này trên thiết bị hiện tại.</Text>
    </>
  );
  if (page === "reminders") return (
    <>
      <Section title="Quyền thiết bị">
        <Row icon="smartphone" title="Thông báo hệ thống" detail={reminders.notificationsReady === null ? "Đang kiểm tra quyền" :
          reminders.notificationsReady ? "Đã cho phép" : "Chưa cho phép"} onPress={onOpenDeviceSettings} />
      </Section>
      <View style={styles.sectionCard}>
        <Text accessibilityRole="header" style={styles.heading}>Báo trước mặc định</Text>
        <ReminderSelect label="Sự kiện lịch mới" value={reminders.eventOffset}
          onChange={(value) => runAction(() => reminders.setReminderPreference("event", value))} />
        <ReminderSelect label="Công việc được giao" zeroLabel="Khi công việc đến hạn" value={reminders.taskOffset}
          onChange={(value) => runAction(() => reminders.setReminderPreference("task", value))} />
      </View>
    </>
  );

  const names = user.name.trim().split(/\s+/);
  const initials = (names[0].charAt(0) + (names.length > 1 ? names[names.length - 1].charAt(0) : "")).toUpperCase();
  const confirmLogout = () => Alert.alert("Đăng xuất khỏi DayMate?", "Lời nhắc đã lên lịch trên thiết bị này sẽ được hủy.", [
    { text: "Ở lại", style: "cancel" },
    { text: "Đăng xuất", style: "destructive", onPress: onLogout },
  ]);
  return (
    <>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {initials ? <Text style={styles.profileAvatarText}>{initials}</Text> : <Icon name="user" color={colors.accent} />}
        </View>
        <View style={styles.profileInfo}>
          <Text accessibilityRole="header" style={styles.profileName}>{user.name}</Text>
          <Text selectable style={styles.profileEmail}>{user.email}</Text>
        </View>
      </View>
      <Section title="Tài khoản và ứng dụng">
        <Row icon="settings" title="Cài đặt" detail="Lời nhắc, lịch và kết nối" onPress={() => onOpenPage("settings")} />
        <Row icon="bell" title="Thông báo" detail={hasUnreadNotifications ? "Có thông báo chưa đọc" : undefined} onPress={onOpenInbox} divided />
        <Row icon="help-circle" title="Trợ giúp" onPress={() => onOpenPage("help")} divided />
      </Section>
      <Section title="Phiên đăng nhập">
        <Row icon="log-out" title="Đăng xuất" onPress={confirmLogout} destructive />
      </Section>
    </>
  );
}
