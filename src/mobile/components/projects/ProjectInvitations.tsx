import { useUiCopy } from "../../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { getIncomingInvitations, respondToProjectInvitation, type IncomingInvitation } from "../../services/api/projects.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import { errorMessage } from "../../utils/errors.ts";

export default function ProjectInvitations({ onJoined, onPendingChange, invitationId, initiallyExpanded = false }: {
  onPendingChange?: (pending: boolean) => void;
  invitationId?: string;
  initiallyExpanded?: boolean;
  onJoined: (kind: IncomingInvitation["project"]["kind"]) => Promise<unknown>;
}) {
  const uiCopy = useUiCopy();
  const [rows, setRows] = useState<IncomingInvitation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const pending = useRef("");
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const invitations = await getIncomingInvitations();
      if (sequence.current === request) {
        setRows(invitations);
        setLoaded(true);
        setError("");
      }
    } catch {
      if (sequence.current === request) setError(uiCopy("Chưa tải được lời mời."));
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!pending.current && AppState.currentState === "active") void load();
    }, 15_000);
    return () => { sequence.current++; clearInterval(timer); };
  }, [load]);

  useEffect(() => {
    onPendingChange?.(rows.length > 0);
  }, [rows.length, onPendingChange]);

  const linked = rows.find((row) => row._id === invitationId);
  const ordered = linked ? [linked, ...rows.filter((row) => row._id !== linked._id)] : rows;
  useEffect(() => {
    if (invitationId) {
      setExpanded(true);
      void load();
    }
  }, [invitationId, load]);

  const respond = async (row: IncomingInvitation, accept: boolean) => {
    if (pending.current) return;
    const id = row._id;
    pending.current = id;
    setBusy(id);
    setError("");
    setFeedback("");
    try {
      await respondToProjectInvitation(id, accept);
      sequence.current++;
      setRows((current) => current.filter((item) => item._id !== id));
      setFeedback(accept ? uiCopy("Bạn đã tham gia dự án.") : uiCopy("Đã từ chối lời mời."));
      if (accept) await onJoined(row.project.kind).catch(() => setError(uiCopy("Đã tham gia. Hãy làm mới danh sách dự án.")));
    } catch (cause) {
      setError(errorMessage(cause, uiCopy("Chưa xử lý được lời mời.")));
    } finally {
      pending.current = "";
      setBusy("");
    }
  };

  return (
    <View style={s.panel}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        style={s.row}
        onPress={() => { setExpanded(!expanded); if (!expanded) void load(); }}>
        <Icon name="mail" size={18} color={colors.primaryDark} />
        <Text style={[styles.strong, s.title]}>{uiCopy("Lời mời dự án")}</Text>
        {!!rows.length && <Text style={s.count}>{rows.length}</Text>}
        <Icon name={expanded ? "chevron-up" : "chevron-down"} size={17} />
      </Pressable>
      {expanded && (
        <View style={s.body}>
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!feedback && <Text style={styles.muted} accessibilityLiveRegion="polite">{feedback}</Text>}
          {loaded && !linked && !!invitationId && !feedback && <Text style={styles.muted}>{uiCopy("Liên kết đã hết hạn, đã được xử lý hoặc dành cho tài khoản khác.")}</Text>}
          {!rows.length && !invitationId && !error && !feedback && <Text style={styles.muted}>{loaded ? uiCopy("Chưa có lời mời đang chờ.") : uiCopy("Đang tải lời mời…")}</Text>}
          {ordered.map((row) => (
            <View key={row._id} style={s.item}>
              <Text style={styles.strong}>{row.project.name}</Text>
              <Text style={styles.muted}>
                {row.invitedBy?.name || uiCopy("Thành viên dự án")} {uiCopy("mời bạn ·")} {row.role === "manager" ? uiCopy("Người phụ trách") : row.project.parentProject ? uiCopy("Dự án con") : row.project.kind === "hierarchical" ? uiCopy("Dự án tổng") : uiCopy("Dự án")}
              </Text>
              <View style={s.actions}>
                <Button label={busy === row._id ? uiCopy("Đang xử lý…") : uiCopy("Chấp nhận")} onPress={() => void respond(row, true)} disabled={!!busy} />
                <Button label={uiCopy("Từ chối")} onPress={() => void respond(row, false)} disabled={!!busy} secondary />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface },
  row: { minHeight: 47, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 9 },
  title: { flex: 1, fontSize: 14 },
  count: { color: colors.primaryDark, fontWeight: "800", borderRadius: 9, backgroundColor: colors.primarySoft, paddingHorizontal: 7, paddingVertical: 3 },
  body: { padding: 12, paddingTop: 0, gap: 9 },
  item: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 9, gap: 5 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
