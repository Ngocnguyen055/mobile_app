import React, { memo } from "react";
import { View } from "react-native";

import {
  CALENDAR_SCOPE_OPTIONS,
  type CalendarScope,
} from "../../domain/calendarPolicy.ts";
import { styles } from "../../styles/app.ts";
import IconButton from "./IconButton.tsx";
import SegmentedControl from "./SegmentedControl.tsx";

type CalendarToolbarProps = {
  scope: CalendarScope;
  onScopeChange: (scope: CalendarScope) => void;
  onRefresh: () => void;
  refreshing: boolean;
};

function CalendarToolbar({ scope, onScopeChange, onRefresh, refreshing }: CalendarToolbarProps) {
  return (
    <View style={[styles.contextToolbar, styles.calendarToolbar]}>
      <View style={styles.contactText}>
        <SegmentedControl label="Phạm vi lịch" options={CALENDAR_SCOPE_OPTIONS} value={scope} onChange={onScopeChange} />
      </View>
      <IconButton icon="refresh-cw" label="Làm mới lịch" onPress={onRefresh} busy={refreshing} />
    </View>
  );
}

export default memo(CalendarToolbar);
