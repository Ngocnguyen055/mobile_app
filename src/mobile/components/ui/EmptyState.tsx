import { StyleSheet, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors, radius } from "../../styles/theme.ts";
import Button from "./Button.tsx";
import Icon, { type IconName } from "./Icon.tsx";

export default function EmptyState({ icon, title, description, action }: {
  icon: IconName;
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.emptyCard}>
      <View style={s.icon}>
        <Icon name={icon} color={colors.primaryDark} />
      </View>
      <Text style={[styles.strong, s.center]}>{title}</Text>
      {!!description && <Text style={[styles.muted, s.center]}>{description}</Text>}
      {action && <Button label={action.label} onPress={action.onPress} secondary />}
    </View>
  );
}

const s = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  center: { textAlign: "center" },
});
