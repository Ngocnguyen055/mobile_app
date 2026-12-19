import { useCallback, useRef, type Ref } from "react";
import { Platform, ScrollView, TextInput, type LayoutChangeEvent, type ScrollViewProps } from "react-native";
import { focusedFieldScrollOffset } from "../../domain/keyboardLayout.ts";

/** Recheck the focused field when the keyboard reduces the form's scrollable area. */
export default function FormScrollView({ ref, onLayout, onScroll, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const scroll = useRef<ScrollView | null>(null);
  const offset = useRef(0);
  const height = useRef(0);

  const layout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    const shrank = height.current > nextHeight;
    height.current = nextHeight;
    onLayout?.(event);

    if (Platform.OS !== "android" || !shrank || nextHeight <= 0) return;
    requestAnimationFrame(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const form = scroll.current;
      const inner = form?.getInnerViewNode();
      if (!input || !form || !inner) return;
      input.measureLayout(inner, (_x, y, _width, fieldHeight) => {
        if (scroll.current !== form || TextInput.State.currentlyFocusedInput() !== input) return;
        const target = focusedFieldScrollOffset(offset.current, height.current, y, fieldHeight);
        if (Math.abs(target - offset.current) > 1) form.scrollTo({ y: target, animated: false });
      }, () => {});
    });
  };

  const setScroll = useCallback((value: ScrollView | null) => {
    scroll.current = value;
    if (typeof ref === "function") ref(value);
    else if (ref) ref.current = value;
  }, [ref]);

  return <ScrollView {...props} ref={setScroll} keyboardShouldPersistTaps={props.keyboardShouldPersistTaps ?? "handled"}
    onLayout={layout} onScroll={(event) => {
      offset.current = event.nativeEvent.contentOffset.y;
      onScroll?.(event);
    }} scrollEventThrottle={props.scrollEventThrottle ?? 16} />;
}
