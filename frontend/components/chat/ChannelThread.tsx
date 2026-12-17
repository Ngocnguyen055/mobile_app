import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { randomUUID } from "expo-crypto";
import type { ChatGroup, ChatMessage, ThreadReply } from "../../domain/chat.ts";
import { getChannelReplies, sendChannelReply } from "../../services/api/chat.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { errorMessage } from "../../utils/errors.ts";

export type OpenThread = { group: ChatGroup; message: ChatMessage; authorName: string };

export default function ChannelThread({ thread, readOnly, onClose }: {
  thread: OpenThread;
  readOnly: boolean;
  onClose: () => void;
}) {
  const { language, t } = useLanguage();
  const { group, message, authorName } = thread;
  const [replies, setReplies] = useState<ThreadReply[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const attempt = useRef<{ body: string; id: string } | null>(null);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (sending.current) return;
      try {
        const list = await getChannelReplies(group, message);
        if (active && !sending.current) { setReplies(list); setReady(true); setError(""); }
      } catch (cause) {
        if (active) {
          setReady(false);
          setError(errorMessage(cause, t("Chưa tải được luồng.", "Thread could not be loaded.")));
        }
      }
    };
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 8000);
    return () => { active = false; clearInterval(timer); };
  }, [group.id, message.messageId, message.senderId, language]);
  const send = async () => {
    const text = body.trim();
    if (!text || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    if (attempt.current?.body !== text) attempt.current = { body: text, id: randomUUID() };
    try {
      const reply = await sendChannelReply(group, message, text, attempt.current.id);
      setReplies((current) => [...current.filter((row) => row.id !== reply.id), reply]);
      setBody("");
      attempt.current = null;
      requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: true }));
    } catch (cause) {
      setError(errorMessage(cause, t("Chưa gửi được phản hồi.", "Reply could not be sent.")));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const formatTime = (value: string) => new Intl.DateTimeFormat(language === "en" ? "en" : "vi-VN", {
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));

  return <View style={s.root}>
    <View style={s.top}>
      <Icon name="message-circle" color={colors.primaryDark} />
      <Text accessibilityRole="header" style={s.title}>{t("Luồng thảo luận", "Thread")}</Text>
      <IconButton icon="x" label={t("Đóng luồng", "Close thread")} onPress={onClose} />
    </View>
    <ScrollView style={s.scroll} contentContainerStyle={s.content} ref={scroll} keyboardShouldPersistTaps="handled">
      <View style={s.parent}>
        <Text style={s.name}>{authorName}</Text>
        <Text selectable style={s.body}>{message.body || message.attachments?.map((file) => file.name).join(", ")}</Text>
      </View>
      <Text style={s.meta}>{ready ? `${replies.length} ${t("phản hồi", "replies")}` : t("Đang tải…", "Loading…")}</Text>
      {replies.map((reply) => <View key={reply.id} style={s.reply}>
        <View style={s.avatar}><Text style={s.name}>{reply.authorName.charAt(0).toUpperCase() || "?"}</Text></View>
        <View style={s.replyBody}>
          <Text style={s.name}>{reply.authorName} <Text style={s.meta}>{formatTime(reply.createdAt)}</Text></Text>
          <Text selectable style={s.body}>{reply.body}</Text>
        </View>
      </View>)}
      {!!error && <Text style={s.error}>{error}</Text>}
    </ScrollView>
    {!readOnly && ready && <View style={s.form}>
      <TextInput style={s.input} value={body} onChangeText={setBody} editable={!busy}
        placeholder={t("Trả lời trong luồng…", "Reply in thread…")} placeholderTextColor={colors.textSoft} maxLength={3000} multiline />
      <Pressable accessibilityRole="button" accessibilityLabel={t("Gửi phản hồi", "Send reply")} style={s.send}
        disabled={busy || !body.trim()} onPress={() => void send()}>
        <Icon name="send" size={18} color={busy || !body.trim() ? colors.textSoft : colors.primaryDark} />
      </Pressable>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  top: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, borderBottomWidth: 1, borderColor: colors.border },
  title: { flex: 1, color: colors.text, fontWeight: "800" },
  scroll: { flex: 1 },
  content: { padding: 10, gap: 10 },
  parent: { borderRadius: 9, backgroundColor: colors.primarySoft, padding: 9, gap: 5 },
  name: { color: colors.text, fontWeight: "800", fontSize: 13 },
  body: { color: colors.text, fontSize: 13, lineHeight: 19 },
  meta: { color: colors.textSoft, fontWeight: "500", fontSize: 12 },
  reply: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  avatar: { width: 27, height: 27, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceMuted },
  replyBody: { flex: 1, gap: 3 },
  error: { color: colors.dangerDark, fontSize: 12 },
  form: { flexDirection: "row", borderTopWidth: 1, borderColor: colors.border, padding: 8, gap: 5 },
  input: { flex: 1, padding: 7, color: colors.text, maxHeight: 120, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  send: { minWidth: 38, minHeight: 42, alignItems: "center", justifyContent: "center" },
});
