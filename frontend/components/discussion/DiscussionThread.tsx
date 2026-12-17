import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { idOf } from "../../domain/projectPolicy.ts";
import { getDiscussionComments, removeDiscussionComment, saveDiscussionComment } from "../../services/api/discussions.ts";
import { uiSystemCopy, useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/discussion.ts";
import { colors } from "../../styles/theme.ts";
import type { Discussion, DiscussionComment, DocumentRow, Project } from "../../types/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import { errorMessage } from "../../utils/errors.ts";
import Button from "../ui/Button.tsx";
import { DialogModal, useDialog } from "../ui/DialogProvider.tsx";
import DraftInput from "../ui/DraftInput.tsx";
import IconButton from "../ui/IconButton.tsx";
import DiscussionPost, { DiscussionAvatar } from "./DiscussionPost.tsx";

export default function DiscussionThread({ post, project, userId, onClose, onCountChange, onDownload }: {
  post: Discussion;
  project: Project;
  userId: string;
  onClose: () => void;
  onCountChange: (count: number) => void;
  onDownload: (file: DocumentRow) => void;
}) {
  const uiCopy = useUiCopy();
  const { show } = useDialog();
  const list = useRef<FlatList<DiscussionComment>>(null);
  const pending = useRef(false);
  const scrollOnContentChange = useRef(false);
  const [comments, setComments] = useState<DiscussionComment[] | null>(null);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [writeError, setWriteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<DiscussionComment | null>(null);
  const [draft, setDraft] = useState("");
  const [composerKey, setComposerKey] = useState(0);
  const writable = !project.archived;

  useEffect(() => {
    const request = new AbortController();
    setLoadError("");
    void getDiscussionComments(project._id, post._id, request.signal).then((rows) => {
      if (!request.signal.aborted) {
        setComments(rows);
        onCountChange(rows.length);
      }
    }).catch((error: unknown) => {
      if (!request.signal.aborted) setLoadError(uiSystemCopy(errorMessage(error)));
    });
    return () => request.abort();
  }, [onCountChange, post._id, project._id, reload]);

  const resetComposer = (comment: DiscussionComment | null) => {
    setEditing(comment);
    setDraft(comment?.body ?? "");
    setWriteError("");
    setComposerKey((key) => key + 1);
  };

  const write = async (action: () => Promise<void>) => {
    if (!writable || pending.current) return;
    pending.current = true;
    setBusy(true);
    setWriteError("");
    try {
      await action();
    } catch (error) {
      setWriteError(uiSystemCopy(errorMessage(error)));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const submit = () => {
    const body = draft.trim();
    if (!body || !comments) return;
    void write(async () => {
      const saved = await saveDiscussionComment(project._id, post._id, editing, body);
      scrollOnContentChange.current = !editing;
      setComments((rows) => editing ? (rows ?? []).map((row) => row._id === saved._id ? saved : row) : [...(rows ?? []), saved]);
      if (!editing) onCountChange(comments.length + 1);
      resetComposer(null);
    });
  };

  const commentMenu = (comment: DiscussionComment, own: boolean) => {
    show(uiCopy("Tùy chọn bình luận"), undefined, [
      ...(own ? [{ text: uiCopy("Sửa"), icon: "edit-3" as const, onPress: () => resetComposer(comment) }] : []),
      { text: uiCopy("Xóa"), icon: "trash-2", style: "destructive", onPress: () => {
        show(uiCopy("Xóa bình luận?"), uiCopy("Thao tác này xóa nội dung khỏi dự án."), [
          { text: uiCopy("Hủy"), style: "cancel" },
          { text: uiCopy("Xóa"), style: "destructive", onPress: () => void write(async () => {
            await removeDiscussionComment(project._id, post._id, comment._id);
            setComments((rows) => (rows ?? []).filter((row) => row._id !== comment._id));
            onCountChange(Math.max(0, (comments?.length ?? 0) - 1));
            if (editing?._id === comment._id) resetComposer(null);
          }) },
        ]);
      } },
    ], { presentation: "sheet" });
  };

  const close = () => { if (!pending.current) onClose(); };

  return <DialogModal animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.editorPage}>
      <KeyboardAvoidingView style={s.editorPage} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={s.editorHeader}>
          <IconButton icon="arrow-left" label={uiCopy("Quay lại")} onPress={close} />
          <View style={s.feedHeaderCopy}>
            <Text accessibilityRole="header" style={s.editorTitle}>{uiCopy("Bình luận")}</Text>
            <Text numberOfLines={1} style={s.muted}>{project.name}</Text>
          </View>
        </View>
        <FlatList ref={list} data={comments ?? []} keyExtractor={(row) => row._id}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={s.threadList}
          onContentSizeChange={() => {
            if (!scrollOnContentChange.current) return;
            scrollOnContentChange.current = false;
            list.current?.scrollToEnd({ animated: true });
          }}
          ListHeaderComponent={<>
            <View style={s.threadPost}><DiscussionPost post={post} projectId={project._id} onDownload={onDownload} /></View>
            <Text accessibilityRole="header" style={s.threadHeading}>{uiCopy("Bình luận ({0})", comments?.length ?? post.commentCount ?? 0)}</Text>
          </>}
          ListEmptyComponent={loadError ? <View style={s.threadEmpty}>
            <Text accessibilityLiveRegion="polite" style={s.editorError}>{loadError}</Text>
            <Button quiet label={uiCopy("Thử lại")} onPress={() => setReload((value) => value + 1)} />
          </View> : comments ? <Text style={s.threadEmptyCopy}>{uiCopy("Chưa có bình luận.")}</Text> :
            <ActivityIndicator style={s.threadEmpty} color={colors.primary} />}
          renderItem={({ item }) => {
            const own = idOf(item.author) === userId;
            return <View style={s.comment}>
              <DiscussionAvatar name={item.author?.name} small />
              <View style={s.commentCopy}>
                <Text style={s.authorName}>{item.author?.name || uiCopy("Thành viên dự án")}</Text>
                <Text style={s.muted}>{formatViDateTime(item.createdAt)}</Text>
                <Text selectable style={s.commentText}>{item.body}</Text>
              </View>
              {writable && (own || project.permissions.moderate) && <IconButton icon="more-horizontal"
                label={uiCopy("Tùy chọn bình luận")} onPress={() => { if (!pending.current) commentMenu(item, own); }} />}
            </View>;
          }} />
        {writable && <View style={s.threadComposer}>
          {!!writeError && <Text accessibilityLiveRegion="polite" style={s.editorError}>{writeError}</Text>}
          {editing && <View style={s.editingLine}>
            <Text style={[s.authorName, s.feedHeaderCopy]}>{uiCopy("Sửa bình luận của bạn")}</Text>
            <IconButton icon="x" label={uiCopy("Hủy sửa bình luận")} onPress={() => { if (!pending.current) resetComposer(null); }} />
          </View>}
          <View style={s.composerRow}>
            <DraftInput key={composerKey} initialValue={draft} onChangeText={setDraft} multiline maxLength={2000}
              editable={!busy && !!comments} autoFocus={!!editing} style={s.commentInput}
              accessibilityLabel={uiCopy("Viết bình luận")} placeholder={uiCopy("Viết bình luận")}
              placeholderTextColor={colors.textSoft} />
            <Button label={editing ? uiCopy("Lưu") : uiCopy("Gửi")} icon={editing ? "check" : "send"}
              disabled={busy || !comments || !draft.trim()} onPress={submit} />
          </View>
        </View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </DialogModal>;
}
