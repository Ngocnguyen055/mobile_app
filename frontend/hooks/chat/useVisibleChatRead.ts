import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import type { StoredMessage } from "../../domain/chat.ts";
import { useCallObscuresChat } from "../../components/chat/ProjectCallButton.tsx";

export function useVisibleChatRead(
  visible: boolean,
  rows: readonly StoredMessage[],
  markVisible: (rows: readonly StoredMessage[]) => void,
) {
  const covered = useCallObscuresChat();
  const latestMark = useRef(markVisible);
  latestMark.current = markVisible;
  useEffect(() => {
    if (!visible || covered || !rows.length) return;
    const mark = () => latestMark.current(rows);
    if (AppState.currentState === "active") mark();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") mark();
    });
    return () => listener.remove();
  }, [visible, covered, rows]);
}
