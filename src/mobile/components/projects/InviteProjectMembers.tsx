import { useUiCopy } from "../../services/language.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { getProjectInvitations, inviteProjectMember, projectInvitationLink, revokeProjectInvitation, searchProjectCandidates, type OutgoingInvitation } from "../../services/api/projects.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import type { Project, User } from "../../types/api.ts";
import Icon from "../ui/Icon.tsx";
import { errorMessage } from "../../utils/errors.ts";

export default function InviteProjectMembers({ project }: { project: Project }) {
  const uiCopy = useUiCopy();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<User[]>([]);
  const [sent, setSent] = useState<OutgoingInvitation[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const action = useRef(false);
  const report = (cause: unknown) => setError(errorMessage(cause, uiCopy("Chưa xử lý được lời mời.")));
  const id = project._id;
  const refresh = useCallback(async () => setSent(await getProjectInvitations(id)), [id]);

  useEffect(() => { void refresh().catch(report); }, [refresh, project.version]);
  useEffect(() => {
    const keyword = query.trim();
    if (keyword.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchProjectCandidates(id, keyword, controller.signal).then((users) => {
        if (!controller.signal.aborted) { setCandidates(users); setSearched(true); }
      }).catch((cause) => { if (!controller.signal.aborted) report(cause); });
    }, 280);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, id]);

  const send = async (user: User) => {
    if (action.current) return;
    action.current = true;
    setBusyId(user._id);
    setError("");
    try {
      const invitation = await inviteProjectMember(id, user._id);
      setSent((current) => [{ ...invitation, recipient: user }, ...current.filter((row) => row._id !== invitation._id)]);
    } catch (cause) {
      report(cause);
    } finally {
      action.current = false;
      setBusyId("");
    }
  };
  const revoke = async (invitationId: string) => {
    if (action.current) return;
    action.current = true;
    setBusyId(invitationId);
    setError("");
    try {
      await revokeProjectInvitation(id, invitationId);
      setSent((current) => current.filter((item) => item._id !== invitationId));
    } catch (cause) {
      report(cause);
    } finally {
      action.current = false;
      setBusyId("");
    }
  };
  const listed = candidates.filter((user) => !sent.some((item) => item.recipient._id === user._id));

  return (
    <View style={s.panel}>
      <View style={s.header}>
        <Icon name="user-plus" size={18} color={colors.primaryDark} />
        <Text style={styles.strong}>{uiCopy("Mời thành viên")}</Text>
      </View>
      <TextInput
        accessibilityLabel={uiCopy("Tìm người theo tên hoặc email")}
        placeholder={uiCopy("Nhập tên hoặc email")}
        placeholderTextColor={colors.textSoft}
        style={styles.input}
        value={query}
        maxLength={120}
        autoCorrect={false}
        autoCapitalize="none"
        onChangeText={(value) => { setQuery(value); setCandidates([]); setSearched(false); setError(""); }}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!query.trim() && !error && (
        query.trim().length < 2 ? <Text style={styles.muted}>{uiCopy("Nhập ít nhất 2 ký tự.")}</Text> :
          !searched ? <Text style={styles.muted}>{uiCopy("Đang tìm…")}</Text> :
            !listed.length ? <Text style={styles.muted}>{uiCopy("Không có tài khoản phù hợp để mời.")}</Text> : null
      )}
      {listed.map((user) => (
        <View key={user._id} style={s.row}>
          <View style={styles.contactText}>
            <Text style={s.name}>{user.name}</Text>
            <Text numberOfLines={1} style={styles.muted}>{user.email}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Mời {0}", user.name)} disabled={!!busyId}
            onPress={() => void send(user)} style={s.action}>
            <Text style={s.actionLabel}>{busyId === user._id ? uiCopy("Đang gửi…") : uiCopy("Gửi lời mời")}</Text>
          </Pressable>
        </View>
      ))}
      {!!sent.length && <Text style={s.name}>{uiCopy("Đang chờ phản hồi")}</Text>}
      {sent.map((row) => (
        <View key={row._id} style={s.row}>
          <View style={styles.contactText}>
            <Text style={s.name}>{row.recipient.name}</Text>
            <Text style={styles.muted}>{row.recipient.email}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Chia sẻ liên kết lời mời với {0}", row.recipient.name)}
            disabled={!!busyId} onPress={() => {
              void Share.share({ message: uiCopy("Lời mời vào {0} dành cho {1}\n{2}", project.name, row.recipient.name, projectInvitationLink(row._id)) }).catch(report);
            }} style={s.action}>
            <Text style={s.actionLabel}>{uiCopy("Gửi link")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Thu hồi lời mời {0}", row.recipient.name)}
            disabled={!!busyId} onPress={() => void revoke(row._id)} style={s.action}>
            <Text style={s.actionLabel}>{uiCopy("Thu hồi")}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 7 },
  name: { color: colors.text, fontWeight: "700" },
  action: { backgroundColor: colors.primarySoft, borderRadius: 9, minHeight: 40, paddingHorizontal: 9, justifyContent: "center" },
  actionLabel: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
});
