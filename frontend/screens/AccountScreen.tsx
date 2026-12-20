import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { useLanguage, useUiCopy } from "../services/language.ts";
import config from "../app.json";
import GoogleCalendarCard from "../components/calendar/GoogleCalendarCard.tsx";
import { useDialog } from "../components/ui/DialogProvider.tsx";
import Icon, { type IconName } from "../components/ui/Icon.tsx";
import ReminderSelect from "../components/ui/ReminderSelect.tsx";
import type { useGoogleCalendar } from "../hooks/useGoogleCalendar.ts";
import { assistantAccessLabels, type useAssistantAccess } from "../hooks/useAssistantAccess.ts";
import { assistantLevels } from "../../shared/assistantAccess.ts";
import type { useReminders } from "../hooks/useReminders.ts";
import { calendarModeOptions, startViewOptions, type AppPreferences } from "../services/appPreferences.ts";
import { styles } from "../styles/app.ts";
import { colors, tones } from "../styles/theme.ts";
import type { User } from "../types/api.ts";

export const accountPageTitles = {
  home: "Cá nhân",
  settings: "Cài đặt",
  reminders: "Thông báo và lời nhắc",
  preferences: "Lịch và khởi động",
  integrations: "Kết nối lịch",
  help: "Trợ giúp",
} as const;

export const accountPageEnglishTitles = { home: "Account", settings: "Settings", reminders: "Notifications and reminders", preferences: "Calendar and startup", integrations: "Calendar connections", help: "Help" } as const;

export type AccountPage = keyof typeof accountPageTitles;

type Props = {
  user: User;
  page: AccountPage;
  preferences: AppPreferences;
  reminders: ReturnType<typeof useReminders>;
  googleCalendar: ReturnType<typeof useGoogleCalendar>;
  assistantAccess: ReturnType<typeof useAssistantAccess>;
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

function Row({ title, detail, icon, onPress, divided, destructive, checked, expanded, tone }: {
  title: string;
  tone?: keyof typeof tones;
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
      {icon && <View style={[styles.preferenceIcon, tone && styles.preferenceIconTile, tone && { backgroundColor: tones[tone].paper }]}>
        <Icon name={icon} size={tone ? 18 : 19} color={destructive ? colors.dangerDark : tone ? tones[tone].ink : colors.textSoft} />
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
  const uiCopy = useUiCopy();
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  return (
    <>
      <Section title={uiCopy("Câu hỏi thường gặp")}>
        {helpTopics.map(([question, answer], index) => (
          <View key={question}>
            <Row title={uiCopy(question)} divided={index > 0} expanded={openTopic === question}
              onPress={() => setOpenTopic(openTopic === question ? null : question)} />
            {openTopic === question && <Text style={styles.preferenceAnswer}>{uiCopy(answer)}</Text>}
          </View>
        ))}
      </Section>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}><Icon name="check" color={colors.accent} size={24} /></View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>DayMate</Text>
          <Text style={styles.profileEmail}>{uiCopy("Phiên bản") + " "}{config.expo.version}</Text>
        </View>
      </View>
    </>
  );
}

const accessDetails: typeof assistantAccessLabels = {
  guide: ["Trả lời từ hướng dẫn có sẵn. Câu hỏi và dữ liệu công việc không được gửi ra ngoài.",
    "Uses built-in guides. Questions and work data stay within DayMate."],
  read: ["Tra cứu lịch, công việc và dự án bạn có quyền xem. Trợ lý không thay đổi dữ liệu.",
    "Look up events, tasks and projects you can access. The assistant can’t change your data."],
  confirm: ["Soạn lịch và công việc để bạn xem lại. Có thể bật thực hiện ngay bên dưới.",
    "Review event and task drafts, or enable immediate actions below."],
};

export default function AccountScreen({ user, page, preferences, reminders, googleCalendar, assistantAccess,
  hasUnreadNotifications, onOpenPage, onOpenInbox, onOpenDeviceSettings, onPreferenceChange, runAction, onLogout }: Props) {
  const uiCopy = useUiCopy();
  const { language, t } = useLanguage();
  const { show: showDialog } = useDialog();
  const localeChoice = language === "en" ? "English" : "Tiếng Việt";
  if (page === "integrations") return <GoogleCalendarCard googleCalendar={googleCalendar} />;
  if (page === "help") return <Help />;
  if (page === "settings") return (
    <>
      <Section title={t("Ngôn ngữ ứng dụng", "App language")} choices>
        <Row title="Tiếng Việt" checked={localeChoice === "Tiếng Việt"} onPress={() => onPreferenceChange("language", "vi")} />
        <Row title="English" checked={localeChoice === "English"} onPress={() => onPreferenceChange("language", "en")} divided />
      </Section>
      <Section title={t("Quyền trợ lý", "Assistant access")} choices>
        {assistantAccess.failed ? <Row icon="refresh-cw" title={t("Chưa xác minh được quyền. Thử lại", "Could not verify access. Retry")}
          onPress={() => void assistantAccess.load()} /> : assistantAccess.level ? assistantLevels.map((level, index) => {
          return <Row key={level} title={t(...assistantAccessLabels[level])} detail={t(...accessDetails[level])}
            checked={level === assistantAccess.level} divided={index > 0}
            onPress={() => { if (!assistantAccess.busy && level !== assistantAccess.level) void assistantAccess.load(level); }} />;
        }) : <Row title={t("Đang tải quyền…", "Loading access…")} onPress={() => {}} />}
      </Section>
      {assistantAccess.level === "confirm" && !assistantAccess.failed && <Section title={t("Khi gửi lệnh", "When sending commands")} choices>
        <Row title={t("Thực hiện ngay", "Run immediately")} checked={assistantAccess.direct}
          detail={t("Tạo, đổi tên, duyệt hoặc xóa theo quyền của bạn. Lệnh xóa có hiệu lực ngay. Tắt để chỉ soạn nháp.",
            "Create, rename, approve or delete within your permissions. Deletions take effect immediately. Turn off for drafts.")}
          onPress={() => {
            if (assistantAccess.busy) return;
            if (assistantAccess.direct) { void assistantAccess.load("confirm"); return; }
            showDialog(t("Cho phép thực hiện ngay?", "Allow immediate actions?"),
              t("Trợ lý sẽ thực hiện lệnh rõ ràng mà không hỏi lại. Xóa công việc cũng xóa nhật ký giờ. Xóa sự kiện cá nhân có thể đồng bộ sang Google.",
                "Explicit commands will run without another confirmation. Deleting tasks removes their time logs. Personal event deletions may sync to Google."),
              [{ text: t("Hủy", "Cancel"), style: "cancel" },
                { text: t("Cho phép", "Allow"), onPress: () => void assistantAccess.load("confirm", false, true) }]);
          }} />
      </Section>}
      <Text style={styles.preferenceDetail} accessibilityLiveRegion="polite">{assistantAccess.busy ? t("Đang cập nhật…", "Updating…") :
        t("Áp dụng cho tài khoản trên mọi thiết bị. Ở mức 2–3, câu hỏi và dữ liệu liên quan có thể được gửi đến dịch vụ AI đã cấu hình. Đổi mức sẽ xóa hội thoại trên máy này.",
          "Applies across devices. At levels 2–3, prompts and relevant data may be sent to the configured AI service. Changing levels clears chats on this device.")}</Text>
      <Section title={t("Tùy chọn ứng dụng", "Application preferences")}>
        <Row icon="bell" title={t(accountPageTitles.reminders, accountPageEnglishTitles.reminders)} detail={t("Quyền thiết bị và thời gian báo trước", "Device permissions and reminder lead time")} onPress={() => onOpenPage("reminders")} />
        <Row icon="sliders" title={t(accountPageTitles.preferences, accountPageEnglishTitles.preferences)} detail={t("Màn mở đầu và kiểu xem lịch", "Start screen and default calendar view")} onPress={() => onOpenPage("preferences")} divided />
        <Row icon="link-2" title="Google Calendar" detail={t("Quản lý đồng bộ lịch cá nhân", "Manage personal calendar sync")} onPress={() => onOpenPage("integrations")} divided />
      </Section>
    </>
  );
  if (page === "preferences") return (
    <>
      <Section title={t("Mở DayMate tại", "Open DayMate at")} choices>
        {startViewOptions.map(([value, label], index) => (
          <Row key={value} title={t(label, { calendar: "Calendar", myTasks: "My tasks", projects: "Projects" }[value])} checked={preferences.startView === value} divided={index > 0}
            onPress={() => onPreferenceChange("startView", value)} />
        ))}
      </Section>
      <Section title={t("Kiểu xem mặc định của Lịch", "Default calendar view")} choices>
        {calendarModeOptions.map(([value, label], index) => (
          <Row key={value} title={t(label, { day: "Day", week: "Week", month: "Month", year: "Year" }[value])} checked={preferences.calendarMode === value} divided={index > 0}
            onPress={() => onPreferenceChange("calendarMode", value)} />
        ))}
      </Section>
      <Text style={styles.preferenceHint}>{t("DayMate lưu các tùy chọn này trên thiết bị hiện tại.", "Preferences are saved on this device.")}</Text>
    </>
  );
  if (page === "reminders") return (
    <>
      <Section title={uiCopy("Quyền thiết bị")}>
        <Row icon="smartphone" title={uiCopy("Thông báo hệ thống")} detail={reminders.notificationsReady === null ? uiCopy("Đang kiểm tra quyền") :
          reminders.notificationsReady ? uiCopy("Đã cho phép") : uiCopy("Chưa cho phép")} onPress={onOpenDeviceSettings} />
      </Section>
      <View style={styles.sectionCard}>
        <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Báo trước mặc định")}</Text>
        <ReminderSelect label={uiCopy("Sự kiện lịch mới")} value={reminders.eventOffset}
          onChange={(value) => runAction(() => reminders.setReminderPreference("event", value))} />
        <ReminderSelect label={uiCopy("Công việc được giao")} zeroLabel={uiCopy("Khi công việc đến hạn")} value={reminders.taskOffset}
          onChange={(value) => runAction(() => reminders.setReminderPreference("task", value))} />
      </View>
    </>
  );

  const names = user.name.trim().split(/\s+/);
  const initials = (names[0].charAt(0) + (names.length > 1 ? names[names.length - 1].charAt(0) : "")).toUpperCase();
  const confirmLogout = () => showDialog(
    uiCopy("Đăng xuất khỏi DayMate?"),
    uiCopy("Lời nhắc đã lên lịch trên thiết bị này sẽ được hủy."),
    [
      { text: uiCopy("Ở lại"), style: "cancel" },
      { text: uiCopy("Đăng xuất"), style: "destructive", onPress: onLogout },
    ],
    { icon: "log-out" },
  );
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
      <Section title={t("Tài khoản", "Account")}>
        <Row icon="settings" tone="leaf" title={t("Cài đặt", "Settings")} detail={t("Ngôn ngữ, lời nhắc và kết nối", "Language, reminders and integrations")} onPress={() => onOpenPage("settings")} />
        <Row icon="bell" tone="ochre" divided title={t("Thông báo", "Inbox")} detail={hasUnreadNotifications ? t("Có thông báo chưa đọc", "You have unread notifications") : undefined} onPress={onOpenInbox} />
        <Row icon="help-circle" tone="plum" divided title={t("Trợ giúp", "Help")} detail={t("Hướng dẫn sử dụng DayMate", "How to use DayMate")} onPress={() => onOpenPage("help")} />
      </Section>
      <Section title={t("Phiên đăng nhập", "Session")}>
        <Row icon="log-out" title={t("Đăng xuất", "Sign out")} onPress={confirmLogout} destructive />
      </Section>
    </>
  );
}
