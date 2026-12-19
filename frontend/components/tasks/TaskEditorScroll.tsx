import FormScrollView from "../ui/FormScrollView.tsx";
import { useUiCopy } from "../../services/language.ts";
import { useRef, useState, type PropsWithChildren } from "react";
import { ScrollView, View, type GestureResponderEvent } from "react-native";

import { styles } from "../../styles/app.ts";

function clamp(value: number, maximum: number) {
  return Math.min(maximum, Math.max(0, value));
}

export default function TaskEditorScroll({ children }: PropsWithChildren) {
  const uiCopy = useUiCopy();
  const scrollView = useRef<ScrollView>(null);
  const drag = useRef<{ pageY: number; thumbTop: number } | null>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [offset, setOffset] = useState(0);
  const maxOffset = Math.max(0, contentHeight - viewportHeight);
  const hasOverflow = viewportHeight > 0 && maxOffset > 0;
  const thumbHeight = hasOverflow
    ? Math.max(Math.min(32, viewportHeight / 2), viewportHeight * viewportHeight / contentHeight)
    : 0;
  const thumbTravel = viewportHeight - thumbHeight;
  const fraction = hasOverflow ? clamp(offset, maxOffset) / maxOffset : 0;
  const thumbTop = fraction * thumbTravel;

  const scrollTo = (value: number) => {
    const y = clamp(value, maxOffset);
    setOffset(y);
    scrollView.current?.scrollTo({ y, animated: false });
  };

  const scrollThumbTo = (top: number) => {
    scrollTo(clamp(top, thumbTravel) / thumbTravel * maxOffset);
  };

  const beginDrag = ({ nativeEvent }: GestureResponderEvent) => {
    const { locationY, pageY } = nativeEvent;
    const onThumb = locationY >= thumbTop && locationY <= thumbTop + thumbHeight;
    const top = onThumb ? thumbTop : clamp(locationY - thumbHeight / 2, thumbTravel);
    drag.current = { pageY, thumbTop: top };
    if (!onThumb) scrollThumbTo(top);
  };

  const moveDrag = ({ nativeEvent }: GestureResponderEvent) => {
    if (drag.current)
      scrollThumbTo(drag.current.thumbTop + nativeEvent.pageY - drag.current.pageY);
  };

  const endDrag = () => {
    drag.current = null;
  };

  return (
    <View style={styles.taskEditorScrollArea}>
      <FormScrollView
        ref={scrollView}
        style={styles.taskEditorScrollView}
        contentContainerStyle={styles.taskEditorContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={({ nativeEvent }) => setViewportHeight(nativeEvent.layout.height)}
        onContentSizeChange={(_width, height) => setContentHeight(height)}
        onScroll={({ nativeEvent }) => {
          if (!drag.current) setOffset(nativeEvent.contentOffset.y);
        }}
      >
        {children}
      </FormScrollView>
      {hasOverflow && (
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={uiCopy("Thanh cuộn biểu mẫu công việc")}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
          accessibilityActions={[
            { name: "increment", label: uiCopy("Cuộn xuống") },
            { name: "decrement", label: uiCopy("Cuộn lên") },
          ]}
          onAccessibilityAction={({ nativeEvent }) =>
            scrollTo(offset + (nativeEvent.actionName === "increment" ? viewportHeight : -viewportHeight))
          }
          style={styles.taskEditorScrollRail}
          onStartShouldSetResponder={() => true}
          onResponderGrant={beginDrag}
          onResponderMove={moveDrag}
          onResponderRelease={endDrag}
          onResponderTerminate={endDrag}
        >
          <View pointerEvents="none" style={styles.taskEditorScrollTrack} />
          <View pointerEvents="none" style={[styles.taskEditorScrollThumb, { top: thumbTop, height: thumbHeight }]} />
        </View>
      )}
    </View>
  );
}
