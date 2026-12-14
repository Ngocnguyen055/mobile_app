import { StyleSheet, View } from "react-native";

import { colors } from "../../styles/theme.ts";
import type { Task } from "../../types/api.ts";
import Icon from "../ui/Icon.tsx";

/**
 * Status shape for task rows. Each status has its own outline so it can be told
 * apart without colour: empty (to do), half (doing), dashed (in review),
 * exclamation (changes requested) and check (done). Decorative: the row label
 * carries the status text for screen readers.
 */
export default function TaskStatusGlyph({ status, size = 22 }: { status: Task["status"]; size?: number }) {
  const ring = { width: size, height: size, borderRadius: size / 2 };
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" } as const;
  if (status === "done")
    return <View {...hidden} style={[s.ring, ring, s.done]}><Icon name="check" size={size * 0.62} color={colors.onAccent} /></View>;
  if (status === "changes")
    return <View {...hidden} style={[s.ring, ring, s.changes]}><Icon name="alert-circle" size={size} color={colors.warning} /></View>;
  if (status === "doing")
    return <View {...hidden} style={[s.ring, ring, s.doing]}>
      <View style={[s.half, { width: size / 2 - 3, height: size - 6, borderTopLeftRadius: size, borderBottomLeftRadius: size }]} />
    </View>;
  return <View {...hidden} style={[s.ring, ring, status === "review" && s.review]} />;
}

const s = StyleSheet.create({
  ring: { borderWidth: 1.5, borderColor: colors.textSoft, alignItems: "center", justifyContent: "center", flexDirection: "row" },
  doing: { borderColor: colors.primary, justifyContent: "flex-start", paddingLeft: 1.5 },
  half: { backgroundColor: colors.primary },
  review: { borderStyle: "dashed", borderColor: colors.primary, borderWidth: 2 },
  changes: { borderWidth: 0 },
  done: { borderColor: colors.success, backgroundColor: colors.success },
});
