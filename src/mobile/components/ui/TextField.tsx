import { TextInput, type TextInputProps } from "react-native";

import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";

type TextFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  editable?: boolean;
  label?: string;
  inputMode?: TextInputProps["inputMode"];
  maxLength?: TextInputProps["maxLength"];
};

export default function TextField({
  value,
  onChangeText,
  placeholder,
  multiline = false,
  editable = true,
  label,
  inputMode,
  maxLength,
}: TextFieldProps) {
  return (
    <TextInput
      style={[styles.input, multiline && styles.multiline]}
      accessibilityLabel={label ?? placeholder}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textSoft}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      autoCapitalize="sentences"
      editable={editable}
      inputMode={inputMode}
      maxLength={maxLength}
    />
  );
}
