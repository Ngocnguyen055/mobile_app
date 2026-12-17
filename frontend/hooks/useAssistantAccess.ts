import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { AssistantLevel } from "../../shared/assistantAccess.ts";
import { getAssistantLevel, setAssistantLevel } from "../services/api/assistantAccess.ts";

const refreshIntervalMs = 15_000;
export const assistantAccessLabels: Record<AssistantLevel, readonly [string, string]> = {
  guide: ["1 · Chỉ hướng dẫn", "1 · Guides only"],
  read: ["2 · Tra cứu dữ liệu", "2 · Read access"],
  confirm: ["3 · Xác nhận trước khi lưu", "3 · Confirm actions"],
};

export function useAssistantAccess(userId: string, visible: boolean) {
  const [access, setAccess] = useState<{ user: string; level: AssistantLevel }>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const saving = useRef(false);
  const load = useCallback(async (next?: AssistantLevel, background = false) => {
    if (saving.current) return;
    const request = ++revision.current;
    saving.current = !!next;
    if (!background) setBusy(true);
    try {
      const level = next ? await setAssistantLevel(next) : await getAssistantLevel();
      if (request === revision.current) {
        setFailed(false);
        setAccess(current => current?.user === userId && current.level === level ? current : { user: userId, level });
      }
    } catch {
      if (request === revision.current) setFailed(true);
    } finally {
      if (request === revision.current) { saving.current = false; setBusy(false); }
    }
  }, [userId]);
  useEffect(() => () => { revision.current++; saving.current = false; }, [userId]);
  useEffect(() => {
    if (!visible) return;
    void load();
    const foreground = AppState.addEventListener("change", state => { if (state === "active") void load(); });
    // A second device may revoke access while a confirmation is still on screen.
    const sync = setInterval(() => {
      if (AppState.currentState === "active") void load(undefined, true);
    }, refreshIntervalMs);
    return () => { foreground.remove(); clearInterval(sync); };
  }, [visible, load]);
  return { level: access?.user === userId ? access.level : undefined, busy, failed, load };
}
