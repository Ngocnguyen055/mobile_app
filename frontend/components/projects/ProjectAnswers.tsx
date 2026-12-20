import { useRef, useState, type ReactNode } from "react";
import { randomUUID } from "expo-crypto";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { projectAnswerHistoryLimit, projectAnswerMinLength, type ProjectAnswer, type ProjectAnswerSource } from "../../../shared/projectAnswers.ts";
import { translateSystemCopy, useLanguage } from "../../services/language.ts";
import { askDayMate } from "../../services/api/projects.ts";
import EventProposal from "./EventProposal.tsx";
import { styles } from "../../styles/app.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";
import type { AssistantLevel } from "../../../shared/assistantAccess.ts";

export type ProjectAnswerTurn = { id: number; question: string; actionId?: string; result?: ProjectAnswer; error?: string; eventStatus?: "saved" | "cancelled"; useAlternative?: boolean };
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

const guideSuggestions = [
  ["Cách tạo lịch?", "How do I create an event?"],
  ["Cách gọi video trong nhóm?", "How do I make a group video call?"],
  ["Cách tạo dự án?", "How do I create a project?"],
] as const;
const projectSuggestions = [
  ["Việc nào có rủi ro trễ bàn giao?", "Which tasks are at risk?"],
  ["Ai quá tải tuần này?", "Who is overloaded this week?"],
  ["Giờ thực tế so với ước tính?", "Actual hours vs estimates?"],
  ["Gần đây có gì thay đổi?", "What changed recently?"],
] as const;
const appSuggestions = [
  ["Tôi tham gia bao nhiêu dự án?", "How many projects have I joined?"],
  ["Tôi đang được giao những việc gì?", "What tasks am I assigned?"],
  ["Tôi có thể xem những dự án nào?", "Which projects can I access?"],
  ["Lịch của tôi hôm nay có gì?", "What's on my calendar today?"],
  ["Google Calendar đã kết nối chưa?", "Is Google Calendar connected?"],
] as const;

function suggestionsFor(level: AssistantLevel, projectId: string | null) {
  if (level === "guide") return guideSuggestions;
  const questions = projectId ? projectSuggestions : appSuggestions;
  if (level === "read") return questions;
  const example = projectId
    ? ["Tạo lịch họp nhóm lúc 14:00 ngày mai", "Create event Team review tomorrow at 14:00"]
    : ["Tạo lịch học lúc 9:00 ngày mai", "Create event Study tomorrow at 09:00"];
  return [...questions, example];
}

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

export default function ProjectAnswers({ projectId, turns, onUpdate, onOpenSource, onOpenTaskDraft, onConfirmEvent, onClose, scopePicker, level, direct, onChange }: {
  direct: boolean;
  onChange: (change: NonNullable<ProjectAnswer["change"]>) => Promise<void>;
  level: AssistantLevel;
  onConfirmEvent: (draft: NonNullable<ProjectAnswer["eventDraft"]>) => Promise<void>;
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
  const suggestions = suggestionsFor(direct ? "read" : level, projectId);

  const submit = async (value: string, retryId?: string) => {
    const text = value.trim();
    if (text.length < projectAnswerMinLength || busy || inFlight.current) return;
    inFlight.current = true;
    const id = (lastTurn?.id ?? 0) + 1;
    const history = turns.filter((turn) => turn.result && turn.result.generation !== "conversation").slice(-3).map((turn) => turn.question);
    const context = turns.flatMap((turn) => turn.result?.answer
      ? [{ question: turn.question, answer: turn.result.answer.slice(0, 900).trim() }] : []).slice(-projectAnswerHistoryLimit);
    const name = [...turns].reverse().find((turn) => turn.result?.preferredName !== undefined)?.result?.preferredName;
    turnToReveal.current = id;
    const actionId = direct && level === "confirm" ? retryId ?? randomUUID() : undefined;
    onUpdate((previous) => [...previous.slice(-29), { id, question: text, actionId }]);
    try {
      const result = await askDayMate(projectId, text, language, history, name ?? undefined, context, actionId);
      if (result.change) {
        try { await onChange(result.change); }
        catch { result.answer += "\n" + t("Đã lưu nhưng chưa tải lại được dữ liệu. Hãy làm mới màn hình.",
          "Saved, but the refresh failed. Please reload the screen."); }
      }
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
          <View style={chat.intro}>
            <Text style={chat.welcome}>{projectId ? t("Cùng xem tình hình dự án", "Review this project") : t("Hôm nay bạn cần gì?", "How can I help today?")}</Text>
            <Text style={chat.reply}>{direct ? t("Lệnh rõ ràng được thực hiện ngay. Ví dụ “Tạo dự án Hội sách”. Khi duyệt, sửa hoặc xóa, chọn đúng phạm vi và đặt tên mục trong ngoặc kép.",
              "Clear commands run immediately. Try “Create project Book fair”. For approvals, edits and deletions, select the right scope and quote the exact name.")
              : level === "guide" ? t("Hỏi cách sử dụng DayMate. Để tra cứu dữ liệu, chạm vào quyền trợ lý ở trên.", "Ask how to use DayMate. Tap the access setting above to enable data lookup.")
              : projectId && level === "read" ? t("Xem tiến độ, tải việc và hoạt động của dự án.", "Check project progress, workload and activity.") : projectId
              ? t("Kiểm tra việc găng, tải của nhóm hoặc chuẩn bị lịch họp. Bạn quyết định khi nào lưu.", "Check critical tasks, team capacity or prepare a meeting. You decide when to save.")
              : t("Xem lịch, tìm việc hoặc chọn dự án để phân tích tiến độ và tải việc.", "Check your calendar, find tasks or select a project to analyse progress and workload.")}</Text>
          </View>
          {suggestions.map(([vi, en]) => (
            <Pressable key={en} accessibilityRole="button" onPress={() => void submit(t(vi, en))} style={chat.suggestion}>
              <Text style={[s.strong, { flex: 1 }]}>{t(vi, en)}</Text>
              <Icon name="arrow-right" size={16} color={colors.primaryDark} />
            </Pressable>
          ))}
        </View>}
        {turns.map((turn) => {
          const { result, error } = turn;
          const open = sourceVisibility[turn.id] ?? (result?.sources.length === 1 && !!result.sources[0].guideDestination);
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
                  <Button label={t("Thử lại", "Try again")} disabled={busy} onPress={() => void submit(turn.question, turn.actionId)} secondary />
                </> : !result ? (
                  <Text accessibilityLiveRegion="polite" style={s.muted}>{t("Đang trả lời…", "Preparing a reply…")}</Text>
                ) : <>
                  {result.answer ? (
                    <Text selectable accessibilityLiveRegion="polite" style={chat.reply}>{result.answer}</Text>
                  ) : (
                    <Text accessibilityLiveRegion="polite" style={s.muted}>{result.generation === "no_sources"
                      ? t("Chưa tìm thấy dữ liệu phù hợp trong dự án. Thử dùng tên công việc, kênh hoặc tệp liên quan.", "No matching project data. Try naming the task, channel, or file.")
                      : result.generation === "offline"
                        ? t("Dịch vụ AI chưa phản hồi. Bạn vẫn có thể mở các nguồn bên dưới.", "The AI service did not respond. You can still open the sources below.")
                        : result.generation === "disabled"
                          ? t("Máy chủ chưa bật mô hình AI. Đây là các nguồn tìm được.", "An AI model is not enabled. Here are the matching sources.")
                          : t("Nguồn tìm được chưa đủ để xác nhận câu trả lời.", "The matching sources did not support a definite answer.")}</Text>
                  )}
                  {level === "confirm" && result.eventDraft && <EventProposal draft={result.eventDraft} status={turn.eventStatus}
                    alternative={result.eventAlternative} useAlternative={turn.useAlternative}
                    onToggle={() => onUpdate(previous => previous.map(item => item.id === turn.id
                      ? { ...item, useAlternative: !item.useAlternative } : item))}
                    onConfirm={onConfirmEvent} onFinish={(eventStatus) => onUpdate(previous => previous.map(item =>
                      item.result?.eventDraft?.requestId === result.eventDraft?.requestId ? { ...item, eventStatus } : item))} />}
                  {level === "confirm" && result.taskDraft && onOpenTaskDraft && (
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
  intro: { paddingTop: 18, paddingBottom: 20, gap: 9 },
  welcome: { color: colors.text, fontSize: 25, fontWeight: "700", letterSpacing: -0.6 },
  suggestions: { paddingHorizontal: 5 },
  suggestion: { minHeight: 56, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  turn: { gap: 8 },
  question: { alignSelf: "flex-end", maxWidth: "86%", backgroundColor: colors.primarySoft, borderRadius: 14, borderBottomRightRadius: 4, padding: 12 },
  answer: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, borderTopLeftRadius: 4, padding: 12, gap: 10 },
  reply: { color: colors.text, fontSize: 15, lineHeight: 23 },
  sourceToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  source: { gap: 3, borderLeftWidth: 2, borderLeftColor: colors.primaryBorder, backgroundColor: colors.background, borderRadius: 8, padding: 9 },
  composer: { width: "100%", maxWidth: 780, alignSelf: "center", flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, minHeight: 48, maxHeight: 120, textAlignVertical: "top" },
});
