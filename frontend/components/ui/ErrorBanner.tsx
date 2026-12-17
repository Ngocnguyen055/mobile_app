import { useLanguage, useUiCopy, translateSystemCopy } from "../../services/language.ts";
import { Text, View } from "react-native";

import Icon from "./Icon.tsx";
import IconButton from "./IconButton.tsx";
import { colors } from "../../styles/theme.ts";
import { styles } from "../../styles/app.ts";

type ErrorBannerProps = {
  message: string;
  onDismiss: () => void;
};

export default function ErrorBanner({ message, onDismiss }: ErrorBannerProps) {
  const uiCopy = useUiCopy();
  const { language } = useLanguage();
  if (!message) return null;

  return (
    <View style={styles.errorBox}>
      <Icon name="alert-circle" size={18} color={colors.dangerDark} />
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{translateSystemCopy(language, message)}</Text>
      <IconButton icon="x" label={uiCopy("Đóng thông báo lỗi")} onPress={onDismiss} />
    </View>
  );
}
