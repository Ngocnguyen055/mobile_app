import { useUiCopy } from "../../services/language.ts";
import { ActivityIndicator, StatusBar, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";

export default function LoadingScreen() {
  const uiCopy = useUiCopy();
  return (
    <View style={styles.loading}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <View style={styles.loadingLogo}>
        <Icon name="sunrise" size={40} color={colors.primary} />
      </View>
      <Text style={styles.loadingTitle}>DayMate</Text>
      <ActivityIndicator color={colors.primary} accessibilityLabel={uiCopy("Đang tải DayMate")} />
    </View>
  );
}
