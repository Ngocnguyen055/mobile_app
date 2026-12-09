import { useUiCopy } from "../../services/language.ts";
import { ActivityIndicator, StatusBar, Text, View } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "./Icon.tsx";

export default function LoadingScreen() {
  const uiCopy = useUiCopy();
  return (
    <View style={styles.loading}>
      <StatusBar barStyle="light-content" backgroundColor={colors.workspace} />
      <View style={styles.loadingLogo}>
        <Icon name="sunrise" size={32} color={colors.workspace} />
      </View>
      <Text style={styles.loadingTitle}>DayMate</Text>
      <ActivityIndicator color={colors.highlight} accessibilityLabel={uiCopy("Đang tải DayMate")} />
    </View>
  );
}
