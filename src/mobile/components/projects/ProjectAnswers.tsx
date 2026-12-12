import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { projectAnswerHistoryLimit, projectAnswerMinLength, type ProjectAnswer, type ProjectAnswerSource } from "../../../shared/projectAnswers.ts";
import { translateSystemCopy, useLanguage } from "../../services/language.ts";
import { askDayMate } from "../../services/api/projects.ts";
import { styles } from "../../styles/app.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";

export type ProjectAnswerTurn = { id: number; question: string; result?: ProjectAnswer; error?: string };
export type UpdateProjectAnswers = (update: (turns: ProjectAnswerTurn[]) => ProjectAnswerTurn[]) => void;

const sourceLabels = {
  project: ["Dự án", "Project"],
  task: ["Công việc", "Task"],
  task_list: ["Việc được giao", "Assigned work"],
  event: ["Sự kiện", "Event"],
  event_list: ["Lịch của tôi", "My calendar"],
  post: ["Bài viết", "Post"],
  file: ["Tệp", "File"],
  message: ["Tin nhắn", "Message"],
  help: ["Hướng dẫn DayMate", "DayMate guide"],
  account: ["Dữ liệu tài khoản", "Account data"],
} as const;

const projectSuggestions = [
  ["Ai phụ trách dự án này?", "Who is the leader of this project?"],
  ["Làm sao để gọi video trong dự án?", "How do I join a project video call?"],
  ["Đồng bộ Google Calendar như thế nào?", "How do I sync Google Calendar?"],
  ["Tuần này có việc nào quá hạn?", "Which tasks are overdue this week?"],
] as const;
const appSuggestions = [
  ["Tôi đang được giao những việc gì?", "What tasks am I assigned?"],
  ["Tôi có thể xem những dự án nào?", "Which projects can I access?"],
  ["Lịch của tôi hôm nay có gì?", "What's on my calendar today?"],
  ["Làm sao để gọi video trong DayMate?", "How do I make a video call in DayMate?"],
] as const;

function AssistantComposer({ busy, onSubmit }: { busy: boolean; onSubmit: (question: string) => void }) {
  const { t } = useLanguage();
  const [question, setQuestion] = useState("");
  const canSend = !busy && question.trim().length >= projectAnswerMinLength;
  const send = () => {
    if (!canSend) return;
    onSubmit(question);
    setQuestion("");
  };
  return (
    <View style={chat.composer}>
      <TextInput multiline accessibilityLabel={t("Nhập câu hỏi", "Enter a question")} value={question} onChangeText={setQuestion} maxLength={500}
        placeholder={t("Nhắn cho trợ lý DayMate…", "Message DayMate Assistant…")}
        returnKeyType="send" submitBehavior="submit" onSubmitEditing={send}
        placeholderTextColor={colors.textSoft} style={[styles.input, chat.input]} />
      <Button label={t("Gửi", "Send")} disabled={!canSend} onPress={send} />
    </View>
  );
}

export default function ProjectAnswers({ projectId, turns, onUpdate, onOpenSource, onOpenTaskDraft, onClose, scopePicker }: {
  projectId: string | null;
  turns: ProjectAnswerTurn[];
  onUpdate: UpdateProjectAnswers;
  onOpenSource: (source: ProjectAnswerSource) => void;
  onOpenTaskDraft?: (draft: NonNullable<ProjectAnswer["taskDraft"]>) => void;
  onClose?: () => void;
  scopePicker?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const { show: showDialog } = useDialog();
  const [composerKey, setComposerKey] = useState(0);
  const [sourceVisibility, setSourceVisibility] = useState<Record<number, boolean>>({});
  const inFlight = useRef(false);
  const conversation = useRef<ScrollView>(null);
  const lastTurn = turns.at(-1);
  const turnToReveal = useRef(lastTurn?.id);
  const busy = !!lastTurn && !lastTurn.result && !lastTurn.error;

  const submit = async (value: string) => {
    const text = value.trim();
    if (text.length < projectAnswerMinLength || busy || inFlight.current) return;
    inFlight.current = true;
    const id = (lastTurn?.id ?? 0) + 1;
    const history = turns.filter((turn) => turn.result && turn.result.generation !== "conversation").slice(-3).map((turn) => turn.question);
    const context = turns.flatMap((turn) => turn.result?.answer
      ? [{ question: turn.question, answer: turn.result.answer.slice(0, 900).trim() }] : []).slice(-projectAnswerHistoryLimit);
    const name = [...turns].reverse().find((turn) => turn.result?.preferredName !== undefined)?.result?.preferredName;
    turnToReveal.current = id;
    onUpdate((previous) => [...previous.slice(-29), { id, question: text }]);
    try {
      const result = await askDayMate(projectId, text, language, history, name ?? undefined, context);
      onUpdate((previous) => previous.map((turn) => turn.id === id ? { ...turn, result } : turn));
    } catch (cause) {
      const error = cause instanceof Error && cause.message
        ? cause.message : t("Chưa tải được câu trả lời. Hãy thử lại.", "Could not load the answer. Try again.");
      onUpdate((previous) => previous.map((turn) => turn.id === id ? { ...turn, error } : turn));
    } finally {
      inFlight.current = false;
    }
  };

  const startNewChat = () => {
    showDialog(t("Bắt đầu cuộc trò chuyện mới?", "Start a new chat?"),
      t("Nội dung cuộc trò chuyện hiện tại sẽ được xóa khỏi màn hình này.", "This clears the current conversation from this screen."),
      [
        { text: t("Hủy", "Cancel"), style: "cancel" },
        { text: t("Chat mới", "New chat"), onPress: () => {
          onUpdate(() => []);
          setComposerKey((key) => key + 1);
          setSourceVisibility({});
          turnToReveal.current = undefined;
        } },
      ]);
  };

  return (
    <View style={chat.container}>
      <View style={chat.header}>
        <View style={chat.avatar}><Icon name="message-circle" color={colors.primaryDark} size={18} /></View>
        <Text accessibilityRole="header" style={[s.heading, chat.headerTitle]}>{t("Trợ lý DayMate", "DayMate Assistant")}</Text>
        <IconButton icon="edit" label={t("Chat mới", "New chat")} onPress={startNewChat} disabled={!turns.length || busy} />
        {onClose && <IconButton icon="x" label={t("Đóng trợ lý", "Close assistant")} onPress={onClose} />}
      </View>
      {scopePicker}
      <ScrollView ref={conversation} style={chat.thread} contentContainerStyle={chat.messages} keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => { turnToReveal.current = undefined; }}>
        {!turns.length && <View style={chat.suggestions}>
          <View style={chat.answer}>
            <Text style={chat.reply}>{t("Bạn có thể hỏi mình cách dùng DayMate, tra cứu thông tin trong dự án hoặc nhờ soạn tin nhắn.", "Ask me how to use DayMate, find information in this project, or draft a message.")}</Text>
          </View>
          {(projectId ? projectSuggestions : appSuggestions).map(([vi, en]) => (
            <Pressable key={en} accessibilityRole="button" onPress={() => void submit(t(vi, en))} style={chat.suggestion}>
              <Text style={s.strong}>{t(vi, en)}</Text>
              <Icon name="arrow-right" size={16} color={colors.primaryDark} />
            </Pressable>
          ))}
        </View>}
        {turns.map((turn) => {
          const { result, error } = turn;
          const open = sourceVisibility[turn.id] ?? false;
          return (
            <View key={turn.id} style={chat.turn} onLayout={turn.id === lastTurn?.id ? ({ nativeEvent: { layout } }) => {
              if (turnToReveal.current !== turn.id) return;
              requestAnimationFrame(() => {
                if (turnToReveal.current !== turn.id) return;
                turnToReveal.current = undefined;
                conversation.current?.scrollTo({ y: layout.y, animated: false });
              });
            } : undefined}>
              <View style={chat.question}><Text selectable style={s.strong}>{turn.question}</Text></View>
              <View style={chat.answer}>
                {error ? <>
                  <Text accessibilityRole="alert" style={styles.error}>{translateSystemCopy(language, error)}</Text>
                  <Button label={t("Thử lại", "Try again")} disabled={busy} onPress={() => void submit(turn.question)} secondary />
                </> : !result ? (
                  <Text accessibilityLiveRegion="polite" style={s.muted}>{t("Đang trả lời…", "Preparing a reply…")}</Text>
                ) : <>
                  {result.answer ? (
                    <Text selectable accessibilityLiveRegion="polite" style={chat.reply}>{result.answer}</Text>
                  ) : (
                    <Text accessibilityLiveRegion="polite" style={s.muted}>{result.generation === "no_sources"
                      ? t("Chưa tìm thấy dữ liệu phù hợp trong dự án. Thử dùng tên công việc, kênh hoặc tệp liên quan.", "No matching project data. Try naming the task, channel, or file.")
                      : result.generation === "offline"
                        ? t("Mô hình AI cục bộ đang ngoài tuyến. Bạn vẫn có thể mở các nguồn bên dưới.", "The local AI model is offline. You can still open the sources below.")
                        : result.generation === "disabled"
                          ? t("Máy chủ chưa bật mô hình AI. Đây là các nguồn tìm được.", "An AI model is not enabled. Here are the matching sources.")
                          : t("Nguồn tìm được chưa đủ để xác nhận câu trả lời.", "The matching sources did not support a definite answer.")}</Text>
                  )}
                  {result.taskDraft && onOpenTaskDraft && (
                    <Button label={t("Mở bản nháp công việc", "Review task draft")} secondary
                      onPress={() => { if (result.taskDraft) onOpenTaskDraft(result.taskDraft); }} />
                  )}
                  {result.sources.length > 0 && <>
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                      onPress={() => setSourceVisibility((previous) => ({ ...previous, [turn.id]: !open }))} style={chat.sourceToggle}>
                      <Icon name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.primaryDark} />
                      <Text style={s.strong}>{result.generation === "sources_only" ? t("Kết quả tìm thấy", "Search results") : t("Nguồn", "Sources")} · {result.sources.length}</Text>
                    </Pressable>
                    {open && result.sources.map((source, index) => (
                      <Pressable key={`${source.kind}:${source.id}:${index}`}
                        accessibilityRole={(source.kind === "help" || source.kind === "account") && !source.guideDestination ? undefined : "button"}
                        disabled={(source.kind === "help" || source.kind === "account") && !source.guideDestination} onPress={() => onOpenSource(source)} style={chat.source}>
                        <Text style={s.muted}>[{index + 1}] {sourceLabels[source.kind][language === "en" ? 1 : 0]}</Text>
                        <Text style={s.strong}>{source.title}</Text>
                        {!!source.excerpt && <Text style={s.muted} numberOfLines={3}>{source.excerpt}</Text>}
                        {source.url && <Text style={s.strong}>{t("Mở liên kết ↗", "Open link ↗")}</Text>}
                        {source.guideDestination && <Text style={s.strong}>{t("Mở màn hình ↗", "Open screen ↗")}</Text>}
                      </Pressable>
                    ))}
                  </>}
                </>}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <AssistantComposer key={composerKey} busy={busy} onSubmit={submit} />
    </View>
  );
}

const chat = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 55, paddingHorizontal: 15, gap: 10, flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { flex: 1 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  thread: { flex: 1 },
  messages: { width: "100%", maxWidth: 780, alignSelf: "center", gap: 15, padding: 14 },
  suggestions: { gap: 8 },
  suggestion: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: colors.surface },
  turn: { gap: 8 },
  question: { alignSelf: "flex-end", maxWidth: "86%", backgroundColor: colors.primarySoft, borderRadius: 14, borderBottomRightRadius: 4, padding: 12 },
  answer: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, borderTopLeftRadius: 4, padding: 12, gap: 10 },
  reply: { color: colors.text, fontSize: 15, lineHeight: 23 },
  sourceToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  source: { gap: 3, borderLeftWidth: 2, borderLeftColor: colors.primaryBorder, backgroundColor: colors.background, borderRadius: 8, padding: 9 },
  composer: { width: "100%", maxWidth: 780, alignSelf: "center", flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, minHeight: 48, maxHeight: 120, textAlignVertical: "top" },
});
