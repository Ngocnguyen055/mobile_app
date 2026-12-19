import { useEffect, useState, type PropsWithChildren } from "react";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import { Dimensions, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View, type LayoutChangeEvent, type ViewProps, type StyleProp, type ViewStyle } from "react-native";
import { remainingKeyboardInset } from "../../domain/keyboardLayout.ts";

type FrameProps = PropsWithChildren<{ style?: StyleProp<ViewStyle>; enabled?: boolean }>;
type Frame = { width: number; screenHeight: number; height: number; restingHeight: number };
type InsetEvent = { nativeEvent: { height: number } };

const NativeKeyboardInsets = Platform.OS === "android" && requireOptionalNativeModule("DayMateKeyboard")
  ? requireNativeView<ViewProps & { onKeyboardInsetChange: (event: InsetEvent) => void }>("DayMateKeyboard")
  : null;

const styles = StyleSheet.create({ frame: { flex: 1, minHeight: 0 } });

function AndroidKeyboardFrame({ style, enabled, children }: FrameProps) {
  const [frame, setFrame] = useState<Frame>();
  const [keyboardHeight, setKeyboardHeight] = useState(() => Keyboard.metrics()?.height ?? 0);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", ({ endCoordinates }) => setKeyboardHeight(endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    setKeyboardHeight(Keyboard.metrics()?.height ?? 0);
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (keyboardHeight || !frame || frame.height === frame.restingHeight) return;
    // Layout may shrink before Android emits keyboardDidShow.
    const timer = setTimeout(() => {
      if (!Keyboard.isVisible()) setFrame((current) => current === frame
        ? { ...frame, restingHeight: frame.height }
        : current);
    }, 250);
    return () => clearTimeout(timer);
  }, [frame, keyboardHeight]);

  const onLayout = ({ nativeEvent: { layout: { height, width } } }: LayoutChangeEvent) => {
    const screenHeight = Dimensions.get("screen").height;
    setFrame((current) => {
      const sameSize = current?.width === width && current.screenHeight === screenHeight;
      if (sameSize && current.height === height) return current;
      return { width, screenHeight, height, restingHeight: sameSize ? Math.max(current.restingHeight, height) : height };
    });
  };

  const inset = enabled && frame ? remainingKeyboardInset(keyboardHeight, frame.restingHeight, frame.height) : 0;
  return <View onLayout={onLayout} style={styles.frame}>
    <View style={[styles.frame, style, { marginBottom: inset }]}>{children}</View>
  </View>;
}

function NativeKeyboardFrame({ style, enabled, children }: FrameProps) {
  const [inset, setInset] = useState(0);
  return <View style={styles.frame}>
    {NativeKeyboardInsets && <NativeKeyboardInsets style={StyleSheet.absoluteFill} pointerEvents="none"
      importantForAccessibility="no-hide-descendants" onKeyboardInsetChange={({ nativeEvent }) => setInset(nativeEvent.height)} />}
    <View style={[styles.frame, style, { marginBottom: enabled ? inset : 0 }]}>{children}</View>
  </View>;
}

export default function KeyboardFrame({ style, enabled = true, children }: FrameProps) {
  if (Platform.OS === "android") {
    const Frame = NativeKeyboardInsets ? NativeKeyboardFrame : AndroidKeyboardFrame;
    return <Frame style={style} enabled={enabled}>{children}</Frame>;
  }
  return <KeyboardAvoidingView style={[styles.frame, style]} enabled={enabled} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    {children}
  </KeyboardAvoidingView>;
}
