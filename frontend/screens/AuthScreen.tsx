import FormScrollView from "../components/ui/FormScrollView.tsx";
import KeyboardFrame from "../components/ui/KeyboardFrame.tsx";
import { uiCopy, useLanguage, useUiCopy } from "../services/language.ts";
import { fitsNewPassword } from "../../shared/accountValidation.ts";
import DraftInput from "../components/ui/DraftInput.tsx";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StatusBar,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Icon from "../components/ui/Icon.tsx";
import { styles } from "../styles/auth.ts";
import { colors } from "../styles/theme.ts";
import type { AuthMode } from "../types/index.ts";

type AuthField = "name" | "email" | "password" | "confirmation";
type FieldErrors = Partial<Record<AuthField, string>>;

const loginFields: readonly AuthField[] = ["email", "password"];
const registerFields: readonly AuthField[] = ["name", ...loginFields, "confirmation"];

type Credentials = {
  name?: string;
  email: string;
  password: string;
};

type Props = {
  mode: AuthMode;
  error: string;
  onModeChange: (mode: AuthMode) => void;
  onSubmit: (credentials: Credentials) => Promise<void>;
  onClearError: () => void;
};

function authErrorMessage(message: string) {
  if (message === "invalid credentials")
    return uiCopy("Email hoặc mật khẩu chưa đúng. Vui lòng thử lại.");
  if (message === "email already used")
    return uiCopy("Email này đã được đăng ký. Bạn có thể chuyển sang đăng nhập.");
  if (/failed to fetch|network request failed/i.test(message))
    return uiCopy("Không thể kết nối máy chủ. Hãy kiểm tra mạng và thử lại.");
  return message;
}
export default function AuthScreen({
  mode,
  error,
  onModeChange,
  onSubmit,
  onClearError,
}: Props) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<AuthField | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const nameInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);
  const confirmationInput = useRef<TextInput>(null);
  const isRegister = mode === "register";

  const changeMode = (next: AuthMode) => {
    setFieldErrors({});
    setFocused(null);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    onClearError();
    onModeChange(next);
  };

  const fieldValues = { name, email, password, confirmation: confirmPassword };
  const fieldRefs = { name: nameInput, email: emailInput, password: passwordInput, confirmation: confirmationInput };

  const validate = (field: AuthField, value: string) => {
    switch (field) {
      case "name": return value.trim() ? "" : uiCopy("Vui lòng nhập họ và tên.");
      case "email": return /^\S+@\S+\.\S+$/.test(value.trim()) ? "" : uiCopy("Nhập email đúng định dạng.");
      case "password":
        if (isRegister && !fitsNewPassword(value))
          return t("Mật khẩu quá dài. Hãy rút ngắn còn tối đa 72 byte UTF-8.", "Shorten your password to at most 72 UTF-8 bytes.");
        return value.length >= 8 ? "" : uiCopy("Mật khẩu cần ít nhất 8 ký tự.");
      case "confirmation": return value && value === password ? "" : uiCopy("Nhập lại đúng mật khẩu ở trên.");
    }
  };

  const blurField = (field: AuthField) => {
    setFocused((current) => current === field ? null : current);
    if (fieldValues[field] || fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: validate(field, fieldValues[field]) }));
    }
  };

  const editField = (field: AuthField, value: string, update: (value: string) => void) => {
    update(value);
    if (error) onClearError();
    if (fieldErrors[field] || (field === "password" && fieldErrors.confirmation)) {
      setFieldErrors((current) => {
        const next = { ...current, [field]: current[field] ? validate(field, value) : undefined };
        if (field === "password" && current.confirmation && value === confirmPassword) next.confirmation = "";
        return next;
      });
    }
  };

  const submit = async () => {
    if (submitting.current) return;
    const fields = isRegister ? registerFields : loginFields;
    const errors: FieldErrors = {};
    for (const field of fields) {
      const issue = validate(field, fieldValues[field]);
      if (issue) errors[field] = issue;
    }
    setFieldErrors(errors);
    onClearError();
    const invalid = fields.find((field) => errors[field]);
    if (invalid) {
      fieldRefs[invalid].current?.focus();
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      await onSubmit({
        name: isRegister ? name.trim() : undefined,
        email: email.trim().toLowerCase(),
        password,
      });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const displayedError = authErrorMessage(error);
  const fieldStyles = (field: AuthField) => [styles.inputWrap, focused === field && styles.inputFocused, fieldErrors[field] && styles.inputInvalid];
  const fieldMessage = (field: AuthField) =>
    !!fieldErrors[field] && (
      <Text accessibilityLiveRegion="polite" style={styles.fieldError}>{fieldErrors[field]}</Text>
    );

  return (
    <SafeAreaView style={styles.page}>
      <View pointerEvents="none" style={styles.topInsetBackdrop} />
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <KeyboardFrame
        style={styles.flex}
      >
        <FormScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <View style={styles.heroInner}>
              <View style={styles.brandRow}>
                <View style={styles.logo}>
                  <Icon name="sunrise" size={26} color={colors.primary} />
                </View>
                <Text style={styles.brandName}>DayMate</Text>
              </View>
              <Text style={styles.heroTitle}>{uiCopy("Lịch và dự án")}</Text>
              <Text style={styles.heroSubtitle}>{uiCopy("Lên lịch, theo dõi công việc và trao đổi với nhóm.")}</Text>
            </View>
          </View>

          <View style={styles.formArea}>
            <View style={styles.formCard}>
              <Text accessibilityRole="header" style={styles.title}>
                {isRegister ? uiCopy("Tạo tài khoản") : uiCopy("Đăng nhập")}
              </Text>
              {isRegister && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>{uiCopy("Họ và tên")}</Text>
                  <View style={fieldStyles("name")}>
                    <Icon name="user" size={18} color={colors.primaryDark} />
                    <DraftInput
                      accessibilityLabel={uiCopy("Họ và tên")}
                      ref={nameInput}
                      accessibilityHint={fieldErrors.name || undefined}
                      autoCapitalize="words"
                      autoComplete="name"
                      editable={!busy}
                      onChangeText={(value) => editField("name", value, setName)}
                      onBlur={() => blurField("name")}
                      onFocus={() => setFocused("name")}
                      returnKeyType="next"
                      submitBehavior="submit"
                      onSubmitEditing={() => emailInput.current?.focus()}
                      placeholder={uiCopy("Nguyễn Văn A")}
                      placeholderTextColor={colors.textSoft}
                      style={styles.input}
                      initialValue={name}
                    />
                  </View>
                  {fieldMessage("name")}
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email</Text>
                <View style={fieldStyles("email")}>
                  <Icon name="mail" size={18} color={colors.primaryDark} />
                  <DraftInput
                    key="email"
                    accessibilityLabel="Email"
                    accessibilityHint={fieldErrors.email || undefined}
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect={false}
                    editable={!busy}
                    keyboardType="email-address"
                    onChangeText={(value) => editField("email", value, setEmail)}
                    onBlur={() => blurField("email")}
                    onFocus={() => setFocused("email")}
                    ref={emailInput}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordInput.current?.focus()}
                    placeholder="ban@email.com"
                    placeholderTextColor={colors.textSoft}
                    style={styles.input}
                    initialValue={email}
                  />
                </View>
                {fieldMessage("email")}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{uiCopy("Mật khẩu")}</Text>
                <View style={fieldStyles("password")}>
                  <Icon name="lock" size={18} color={colors.primaryDark} />
                  <DraftInput
                    key={mode}
                    accessibilityLabel={uiCopy("Mật khẩu")}
                    accessibilityHint={fieldErrors.password || undefined}
                    autoCapitalize="none"
                    autoComplete={
                      isRegister ? "new-password" : "current-password"
                    }
                    editable={!busy}
                    onChangeText={(value) => editField("password", value, setPassword)}
                    onBlur={() => blurField("password")}
                    onFocus={() => setFocused("password")}
                    ref={passwordInput}
                    returnKeyType={isRegister ? "next" : "go"}
                    submitBehavior="submit"
                    onSubmitEditing={() => {
                      if (isRegister) confirmationInput.current?.focus();
                      else void submit();
                    }}
                    placeholder={uiCopy("Tối thiểu 8 ký tự")}
                    placeholderTextColor={colors.textSoft}
                    secureTextEntry={!showPassword}
                    style={styles.input}
                    initialValue={password}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? uiCopy("Ẩn mật khẩu") : uiCopy("Hiện mật khẩu")
                    }
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.revealButton}
                  >
                    <Icon name={showPassword ? "eye-off" : "eye"} size={18} color={colors.primaryDark} />
                  </Pressable>
                </View>
                {fieldMessage("password")}
              </View>

              {isRegister && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>{uiCopy("Xác nhận mật khẩu")}</Text>
                  <View style={fieldStyles("confirmation")}>
                    <Icon name="lock" size={18} color={colors.primaryDark} />
                    <DraftInput
                      accessibilityLabel={uiCopy("Xác nhận mật khẩu")}
                      accessibilityHint={fieldErrors.confirmation || undefined}
                      autoCapitalize="none"
                      autoComplete="new-password"
                      editable={!busy}
                      onChangeText={(value) => editField("confirmation", value, setConfirmPassword)}
                      onBlur={() => blurField("confirmation")}
                      onFocus={() => setFocused("confirmation")}
                      ref={confirmationInput}
                      onSubmitEditing={() => void submit()}
                      placeholder={uiCopy("Nhập lại mật khẩu")}
                      placeholderTextColor={colors.textSoft}
                      returnKeyType="done"
                      secureTextEntry={!showPassword}
                      style={styles.input}
                      initialValue={confirmPassword}
                    />
                  </View>
                  {fieldMessage("confirmation")}
                </View>
              )}

              {!!displayedError && (
                <View accessibilityRole="alert" style={styles.errorBox}>
                  <Text style={styles.errorIcon}>!</Text>
                  <Text style={styles.errorText}>{displayedError}</Text>
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void submit()}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.buttonPressed,
                  busy && styles.disabled,
                ]}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.primaryButtonText}>
                      {isRegister ? uiCopy("Tạo tài khoản") : uiCopy("Đăng nhập")}
                    </Text>
                    <Icon name="arrow-right" size={18} color={colors.onWorkspace} />
                  </>
                )}
              </Pressable>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchPrompt}>
                {isRegister ? uiCopy("Bạn đã có tài khoản?") : uiCopy("Bạn chưa có tài khoản?")}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => changeMode(isRegister ? "login" : "register")}
                style={styles.switchButton}
              >
                <Text style={styles.switchAction}>
                  {isRegister ? uiCopy("Đăng nhập") : uiCopy("Đăng ký ngay")}
                </Text>
              </Pressable>
            </View>

          </View>
        </FormScrollView>
      </KeyboardFrame>
    </SafeAreaView>
  );
}
