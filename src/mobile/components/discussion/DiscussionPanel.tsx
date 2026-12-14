import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { idOf } from "../../domain/projectPolicy.ts";
import { useDiscussion } from "../../hooks/useDiscussion.ts";
import { removeDiscussion, setDiscussionHidden } from "../../services/api/discussions.ts";
import { useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/discussion.ts";
import { colors } from "../../styles/theme.ts";
import type { Discussion, DocumentRow, Project } from "../../types/api.ts";
import { useDialog } from "../ui/DialogProvider.tsx";
import Icon from "../ui/Icon.tsx";
import DiscussionPost from "./DiscussionPost.tsx";
import DiscussionThread from "./DiscussionThread.tsx";
import PostEditorModal from "./PostEditorModal.tsx";

type Props = {
  project: Project;
  userId: string;
  posts: Discussion[];
  legacyDocuments: DocumentRow[];
  onChanged: () => Promise<unknown>;
  onDownload: (document: DocumentRow) => Promise<unknown>;
  onError: (error: string) => void;
};
export default function DiscussionPanel({
  project,
  userId,
  posts,
  legacyDocuments,
  onChanged,
  onDownload,
  onError,
}: Props) {
  const uiCopy = useUiCopy();
  const controller = useDiscussion({ project, onChanged, onError });
  const { show } = useDialog();
  const [openPost, setOpenPost] = useState<Discussion | null>(null);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const openPostId = openPost?._id;
  const updateCommentCount = useCallback((count: number) => {
    if (openPostId) setCommentCounts((counts) => ({ ...counts, [openPostId]: count }));
  }, [openPostId]);
  const { busy, writable, run, openNewPost, openPostEditor, confirmDelete } = controller;
  const download = (document: DocumentRow) => void run(() => onDownload(document), false);
  const postMenu = (post: Discussion) => show(post.title, undefined, [
    ...(idOf(post.author) === userId ? [{ text: uiCopy("Sửa bài"), icon: "edit-3" as const, onPress: () => openPostEditor(post) }] : []),
    ...(project.permissions.moderate ? [{ text: post.hidden ? uiCopy("Hiện lại bài") : uiCopy("Ẩn bài"),
      icon: post.hidden ? "eye" as const : "eye-off" as const,
      onPress: () => void run(() => setDiscussionHidden(project._id, post._id, !post.hidden)) }] : []),
    { text: uiCopy("Xóa bài"), icon: "trash-2", style: "destructive", onPress: () =>
      confirmDelete(uiCopy("Xóa bài đăng?"), () => removeDiscussion(project._id, post._id)) },
  ], { presentation: "sheet" });

  const linkedIds = new Set(
    posts.flatMap((p) => (p.attachments || []).map((file) => file._id)),
  );
  const legacy = legacyDocuments.filter(
    (document) => !linkedIds.has(document._id),
  );

  return (
    <>
      <View style={s.feedHeader}>
        <View style={s.feedHeaderCopy}>
          <Text accessibilityRole="header" style={s.heading}>{uiCopy("Thảo luận")}</Text>
        </View>
        {writable && <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Đăng bài mới")} onPress={openNewPost}
          style={({ pressed }) => [s.feedComposer, pressed && s.buttonPressed]}>
          <Icon name="plus" size={18} color={colors.primaryDark} />
          <Text style={s.feedPrompt}>{uiCopy("Đăng bài mới")}</Text>
        </Pressable>}
      </View>
      <PostEditorModal controller={controller} projectName={project.name} />

      {!posts.length && <Text style={s.muted}>{uiCopy("Chưa có bài thảo luận.")}</Text>}
      <View style={s.feedList}>
        {posts.map((post) => (
          <View key={post._id} style={s.card}>
            <DiscussionPost post={post} projectId={project._id} onDownload={download}
              action={writable && (idOf(post.author) === userId || project.permissions.moderate) &&
                <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Tùy chọn bài {0}", post.title)}
                  disabled={busy} style={s.postMore} onPress={() => postMenu(post)}>
                  <Icon name="more-horizontal" size={22} />
                </Pressable>} />
            <Pressable accessibilityRole="button" onPress={() => setOpenPost(post)}
              style={({ pressed }) => [s.commentAction, pressed && s.buttonPressed]}>
              <Icon name="message-square" size={17} color={colors.primaryDark} />
              <Text style={s.commentActionText}>{uiCopy("Bình luận ({0})", commentCounts[post._id] ?? post.commentCount ?? 0)}</Text>
              <Icon name="chevron-right" size={17} />
            </Pressable>
          </View>
        ))}
      </View>
      {openPost && <DiscussionThread key={openPost._id} post={openPost} project={project} userId={userId}
        onClose={() => setOpenPost(null)} onDownload={download}
        onCountChange={updateCommentCount} />}
      {!!legacy.length && (
        <>
          <Text style={s.heading}>{uiCopy("Tài liệu đã tải lên trước đây")}</Text>
          {legacy.map((document) => <Pressable key={document._id} accessibilityRole="button"
            disabled={busy} onPress={() => download(document)} style={s.selectedFile}>
            <Icon name="file-text" size={18} />
            <Text style={s.fileText}>{document.name} · {Math.ceil(document.size / 1024)} KiB</Text>
            <Icon name="download" size={18} />
          </Pressable>)}
        </>
      )}
    </>
  );
}
