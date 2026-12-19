import KeyboardFrame from "./KeyboardFrame.tsx";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { dayMateSearchMaxLength, dayMateSearchMinLength, type DayMateSearchResults } from "../../../shared/dayMateSearch.ts";
import { searchDayMate } from "../../services/api/search.ts";
import { useLanguage, useUiCopy } from "../../services/language.ts";
import { colors, radius } from "../../styles/theme.ts";
import type { CalendarEvent, Project } from "../../types/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { DialogModal } from "./DialogProvider.tsx";
import Icon, { type IconName } from "./Icon.tsx";
import IconButton from "./IconButton.tsx";

type MatchSet = DayMateSearchResults<CalendarEvent>;

function combine<T extends { _id: string }>(previous: T[], next: T[]) {
  return [...new Map([...previous, ...next].map(row => [row._id, row])).values()];
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={s.section}><Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>{children}</View>;
}

function Result({ title, detail, icon, onPress }: { title: string; detail?: string; icon: IconName; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.result, pressed && s.pressed]}>
    <Icon name={icon} size={19} color={colors.primaryDark} />
    <View style={s.resultBody}>
      <Text style={s.title} numberOfLines={2}>{title}</Text>
      {!!detail && <Text style={s.muted}>{detail}</Text>}
    </View>
    <Icon name="chevron-right" size={17} />
  </Pressable>;
}

export default function DayMateSearch({ onClose, onProject, onTask, onEvent, projects, onPost, onFile }: {
  projects: readonly Project[];
  onPost: (project: string, id: string) => void;
  onFile: (project: string, id: string) => void;
  onClose: () => void;
  onProject: (id: string) => void;
  onTask: (task: MatchSet["tasks"][number]) => void;
  onEvent: (event: CalendarEvent) => void;
}) {
  const { t } = useLanguage();
  const uiCopy = useUiCopy();
  const [text, setText] = useState("");
  const query = text.trim();
  const [requestId, retry] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const names = new Map(projects.map(p => [p._id, p.name]));
  const [outcome, setOutcome] = useState<{ query: string; requestId: number; matches?: MatchSet } | null>(null);
  const current = outcome?.query === query && outcome.requestId === requestId ? outcome : null;
  const matches = current?.matches;

  useEffect(() => {
    if (query.length < dayMateSearchMinLength) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      void searchDayMate(query, request.signal, page).then((matches) => {
        if (request.signal.aborted) return;
        setOutcome(old => {
          const prior = old?.query === query && page ? old.matches : undefined;
          return { query, requestId, matches: prior ? {
            projects: combine(prior.projects, matches.projects), tasks: combine(prior.tasks, matches.tasks),
            events: combine(prior.events, matches.events), posts: combine(prior.posts ?? [], matches.posts ?? []),
            files: combine(prior.files ?? [], matches.files ?? []), more: matches.more,
          } : matches };
        });
      }).catch(() => {
        if (request.signal.aborted) return;
        if (page) setMoreFailed(true);
        else setOutcome({ query, requestId });
      }).finally(() => { if (!request.signal.aborted) setLoadingMore(false); });
    }, page ? 0 : 250);
    return () => { clearTimeout(timer); request.abort(); };
  }, [query, requestId, page]);

  const open = (action: () => void) => { onClose(); action(); };
  return <DialogModal onRequestClose={onClose} animationType="slide">
    <KeyboardFrame><SafeAreaView style={s.page}>
      <View style={s.header}>
        <IconButton label={uiCopy("Quay lại")} icon="arrow-left" onPress={onClose} />
        <Text accessibilityRole="header" style={s.heading}>{t("Tìm trong DayMate", "Search DayMate")}</Text>
      </View>
      <View style={s.field}>
        <Icon name="search" size={19} />
        <TextInput autoFocus accessibilityLabel={t("Từ khóa tìm kiếm", "Search query")} value={text} onChangeText={value => {
          if (value.trim() !== query) {
            setPage(0); setLoadingMore(false); setMoreFailed(false); setOutcome(null);
          }
          setText(value);
        }}
          maxLength={dayMateSearchMaxLength} autoCorrect={false} returnKeyType="search" style={s.input}
          placeholder={t("Tìm theo tên hoặc tiêu đề", "Search by name or title")} placeholderTextColor={colors.textSoft} />
        {!!text && <IconButton compact label={t("Xóa từ khóa", "Clear search")} icon="x" onPress={() => {
          setText(""); setOutcome(null); setPage(0); setMoreFailed(false); setLoadingMore(false);
        }} />}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.results}>
        {query.length < dayMateSearchMinLength ? <Text style={s.muted}>{t("Nhập ít nhất 2 ký tự để tìm dự án, việc, sự kiện, bài thảo luận hoặc tệp.", "Enter at least 2 characters to find projects, tasks, events, discussions or files.")}</Text> : !current
          ? <ActivityIndicator color={colors.primary} accessibilityLabel={t("Đang tìm", "Searching")} /> : !matches
            ? <Pressable accessibilityRole="button" onPress={() => retry((value) => value + 1)} style={s.result}>
              <Text style={s.title}>{t("Chưa tìm được. Thử lại", "Search failed. Try again")}</Text><Icon name="refresh-cw" size={18} />
            </Pressable> : !matches.projects.length && !matches.tasks.length && !matches.events.length && !matches.posts?.length && !matches.files?.length
              ? <Text style={s.muted}>{t("Không tìm thấy kết quả phù hợp.", "No matching results.")}</Text> : null}
        {!!matches?.projects.length && <Section title={uiCopy("Dự án")}>
          {matches.projects.map((project) => <Result key={project._id} title={project.name} icon="folder" onPress={() => open(() => onProject(project._id))} />)}
        </Section>}
        {!!matches?.tasks.length && <Section title={uiCopy("Công việc")}>
          {matches.tasks.map((task) => <Result key={task._id} title={task.title} detail={names.get(task.project)} icon="check-square" onPress={() => open(() => onTask(task))} />)}
        </Section>}
        {!!matches?.events.length && <Section title={t("Sự kiện", "Events")}>
          {matches.events.map((event) => <Result key={event._id} title={event.title} detail={formatViDateTime(event.startsAt)} icon="calendar" onPress={() => open(() => onEvent(event))} />)}
        </Section>}
        {!!matches?.posts?.length && <Section title={uiCopy("Thảo luận")}>
          {matches.posts.map(post => <Result key={post._id} title={post.title} icon="message-square"
            detail={names.get(post.project)} onPress={() => open(() => onPost(post.project, post._id))} />)}
        </Section>}
        {!!matches?.files?.length && <Section title={t("Tệp dự án", "Project files")}>
          {matches.files.map(file => <Result key={file._id} title={file.name} icon="paperclip"
            detail={names.get(file.project)} onPress={() => open(() => onFile(file.project, file._id))} />)}
        </Section>}
        {matches?.more && <Pressable accessibilityRole="button" disabled={loadingMore} style={s.result} onPress={() => {
          setLoadingMore(true);
          if (moreFailed) { setMoreFailed(false); setOutcome(old => old && { ...old, requestId: requestId + 1 }); retry(requestId + 1); }
          else setPage(page + 1);
        }}>{loadingMore ? <ActivityIndicator color={colors.primary} /> :
          <Text style={s.title}>{moreFailed ? t("Thử tải lại", "Retry") : t("Xem thêm kết quả", "Show more results")}</Text>}
        </Pressable>}
      </ScrollView>
    </SafeAreaView></KeyboardFrame>
  </DialogModal>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 3, gap: 8 },
  heading: { flex: 1, fontWeight: "700", fontSize: 22, color: colors.text },
  field: { marginHorizontal: 16, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.action,
    alignItems: "center", flexDirection: "row", gap: 8 },
  input: { minHeight: 48, flex: 1, fontSize: 15, color: colors.text },
  results: { paddingHorizontal: 16, paddingVertical: 14, gap: 13 },
  section: { gap: 2 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, paddingVertical: 6 },
  result: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  resultBody: { flex: 1 },
  title: { flexShrink: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  muted: { color: colors.textSoft, fontSize: 13 },
  pressed: { backgroundColor: colors.surfaceMuted },
});
