import FormScrollView from "../components/ui/FormScrollView.tsx";
import KeyboardFrame from "../components/ui/KeyboardFrame.tsx";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetch as expoFetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import { classroomOrigin } from "../../shared/onlineApi.ts";
import { API_URL, bindClassroom } from "../services/api/client.ts";
import { styles } from "../styles/auth.ts";
import { colors } from "../styles/theme.ts";
import Icon from "../components/ui/Icon.tsx";

const serverKey = "classroom-server";

export default function ClassroomSetup({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!!API_URL);
  const [checking, setChecking] = useState(true);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(serverKey).then((saved) => {
      if (active && !API_URL && saved && classroomOrigin(saved) === saved) {
        bindClassroom(saved);
        setReady(true);
      }
    }).catch(() => {
      if (active) setError("Không đọc được máy chủ đã lưu. Hãy nhập lại địa chỉ.");
    }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  async function connect() {
    if (checking) return;
    const origin = classroomOrigin(name);
    if (!origin) return setError("Kiểm tra lại địa chỉ DayMate có đuôi .onrender.com.");
    setChecking(true);
    setError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await expoFetch(origin + "/health", { signal: controller.signal, redirect: "error" });
      const data = await response.json();
      if (!response.ok || data?.service !== "api" || data?.mongo !== true) throw new Error();
      await SecureStore.setItemAsync(serverKey, origin);
      bindClassroom(origin);
      setReady(true);
    } catch {
      setError("Chưa kết nối được DayMate. Kiểm tra địa chỉ và mạng rồi thử lại.");
    } finally {
      clearTimeout(timeout);
      setChecking(false);
    }
  }

  if (ready) return children;
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardFrame>
      <FormScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroInner}>
            <View style={styles.brandRow}>
              <Icon name="sunrise" size={32} color={colors.primary} />
              <Text style={styles.brandName}>DayMate</Text>
            </View>
            <Text style={styles.heroTitle}>Kết nối máy chủ</Text>
            <Text style={styles.heroSubtitle}>Dán địa chỉ do nhóm DayMate cung cấp. Ứng dụng sẽ lưu địa chỉ này cho những lần sau.</Text>
          </View>
        </View>
        <View style={styles.formArea}>
          <TextInput accessibilityLabel="Địa chỉ máy chủ" keyboardType="url" autoCapitalize="none"
            autoCorrect={false} editable={!checking} value={name} onChangeText={setName}
            placeholder="https://daymate-api-….onrender.com" placeholderTextColor={colors.textSoft}
            style={{ color: colors.text, paddingVertical: 16, borderBottomWidth: 1, borderColor: colors.textSoft, fontSize: 16 }}
            returnKeyType="go" onSubmitEditing={connect} />
          {!!error && <Text accessibilityRole="alert" style={{ marginTop: 12, color: colors.danger }}>{error}</Text>}
          <Pressable accessibilityRole="button" onPress={connect} disabled={checking}
            style={{ marginTop: 24, backgroundColor: colors.primary, borderRadius: 10, padding: 16, alignItems: "center" }}>
            {checking ? <ActivityIndicator color="white" /> : <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>Kết nối</Text>}
          </Pressable>
          {checking && <Text style={styles.heroSubtitle}>Máy chủ có thể cần khoảng một phút để khởi động.</Text>}
        </View>
      </FormScrollView>
      </KeyboardFrame>
    </SafeAreaView>
  );
}
