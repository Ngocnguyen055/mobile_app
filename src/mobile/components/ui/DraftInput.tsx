import { useRef, type Ref } from "react";
import { TextInput, type TextInputProps } from "react-native";

// Keep the initial native value stable while Android composes text. Draft changes
// still reach the form through onChangeText, without echoing them back to the IME.
export default function DraftInput({ initialValue, ref, ...props }: Omit<TextInputProps, "value" | "defaultValue"> & {
  initialValue: string;
  ref?: Ref<TextInput>;
}) {
  const initial = useRef(initialValue);
  return <TextInput {...props} ref={ref} defaultValue={initial.current} />;
}
