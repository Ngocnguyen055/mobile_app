import { uiCopy } from "../../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { ChannelPin, ChatGroup, ChatMessage } from "../../domain/chat.ts";
import { loadChannelPins, setChannelPin } from "../../services/api/chat.ts";

export function useChannelPins(channel: ChatGroup | null) {
  const [result, setResult] = useState<{ id: string; rows: ChannelPin[] }>({ id: "", rows: [] });
  const [state, setState] = useState({ id: "", loading: false, error: "" });
  const [saving, setSaving] = useState(false);
  const active = useRef(channel);
  const revision = useRef(0);
  const savingRef = useRef(false);
  active.current = channel;

  const reload = useCallback(async (interactive = false) => {
    const current = active.current;
    if (!current) return;
    const request = ++revision.current;
    if (interactive) setState({ id: current.id, loading: true, error: "" });
    try {
      const rows = await loadChannelPins(current);
      if (request === revision.current && active.current?.id === current.id) {
        setResult({ id: current.id, rows });
        setState({ id: current.id, loading: false, error: "" });
      }
    } catch {
      if (request === revision.current && active.current?.id === current.id)
        setState({ id: current.id, loading: false, error: uiCopy("Chưa tải được tin ghim trong kênh.") });
    }
  }, []);

  useEffect(() => {
    if (!channel?.id) return;
    void reload(true);
    const timer = setInterval(() => {
      if (!savingRef.current && AppState.currentState === "active") void reload();
    }, 12_000);
    return () => {
      revision.current += 1;
      clearInterval(timer);
    };
  }, [channel?.id, reload]);

  const change = async (message: Pick<ChatMessage, "messageId" | "senderId">, pinned: boolean) => {
    const current = active.current;
    if (!current || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await setChannelPin(current, message, pinned);
      if (active.current?.id === current.id) await reload();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return {
    rows: result.id === channel?.id ? result.rows : [],
    loading: state.id !== channel?.id || state.loading,
    error: state.id === channel?.id ? state.error : "",
    saving,
    reload,
    change,
  };
}
