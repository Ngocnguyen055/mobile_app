import React, { memo } from "react";
import { Text, View } from "react-native";

import type { User } from "../services/api.ts";
import Button from "../components/ui/Button.tsx";
import type { ReminderOffset } from "../services/local.ts";
import ReminderSelect from "../components/ui/ReminderSelect.tsx";
import { styles } from "../styles/app.ts";

type AccountScreenProps = {
  user: User;
  eventReminderOffset: ReminderOffset;
  taskReminderOffset: ReminderOffset;
  onEventReminderChange: (value: ReminderOffset) => void;
  onTaskReminderChange: (value: ReminderOffset) => void;
  onLogout: () => void;
};

function AccountScreen({
  user,
  eventReminderOffset,
  taskReminderOffset,
  onEventReminderChange,
  onTaskReminderChange,
  onLogout,
}: AccountScreenProps) {
  return (
    <>
      <Text style={styles.pageTitle}>Tài khoản</Text>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>
            {user.name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{user.name}</Text>
          <Text style={styles.profileEmail}>{user.email}</Text>
        </View>
        <View style={styles.verifiedBadge}>
          <Text style={styles.verifiedText}>✓</Text>
        </View>
      </View>
      <View style={styles.sectionCard}>
        <Text style={styles.sectionEyebrow}>NHẮC VIỆC</Text>
        <Text style={styles.heading}>Thời điểm nhắc mặc định</Text>
        <ReminderSelect
          label="Sự kiện lịch cá nhân mới"
          value={eventReminderOffset}
          onChange={onEventReminderChange}
        />
        <ReminderSelect
          label="Task được giao"
          zeroLabel="Khi task đến hạn"
          value={taskReminderOffset}
          onChange={onTaskReminderChange}
        />
      </View>
      <View style={styles.sectionCard}>
        <Text style={styles.sectionEyebrow}>PHIÊN ĐĂNG NHẬP</Text>
        <Text style={styles.subtitle}>
          Đăng xuất sẽ xóa phiên và các nhắc hẹn cục bộ trên thiết bị này.
        </Text>
        <Button label="Đăng xuất" onPress={onLogout} secondary />
      </View>
    </>
  );
}

export default memo(AccountScreen);
