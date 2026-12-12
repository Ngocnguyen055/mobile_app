import { useUiCopy } from "../../services/language.ts";
import Icon, { type IconName } from "../ui/Icon.tsx";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { idOf } from "../../domain/projectPolicy.ts";
import {
  removeDiscussion,
  removeDiscussionComment,
  saveDiscussionComment,
  setDiscussionHidden,
} from "../../services/api.ts";
import { styles as s } from "../../styles/discussion.ts";
import type { Discussion, DocumentRow, Project } from "../../types/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";

import { useDiscussion } from "../../hooks/useDiscussion.ts";
import PostEditorModal from "./PostEditorModal.tsx";
import { DialogModal } from "../ui/DialogProvider.tsx";
import DiscussionAttachments from "./DiscussionAttachments.tsx";
import { colors } from "../../styles/theme.ts";
type Props = {
  project: Project;
  userId: string;
  posts: Discussion[];
  legacyDocuments: DocumentRow[];
  onChanged: () => Promise<unknown>;
  onDownload: (document: DocumentRow) => Promise<unknown>;
  onError: (error: string) => void;
};
function Action({
  title,
  action,
  disabled = false,
  icon,
  danger = false,
}: {
  title: string;
  action: () => void;
  disabled?: boolean;
  icon?: IconName;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={action}
      style={[s.button, disabled && s.disabled]}
    >
      {icon && <Icon name={icon} size={16} color={danger ? colors.dangerDark : colors.primaryDark} />}
      <Text style={[s.buttonText, danger && s.dangerText]}>{title}</Text>
    </Pressable>
  );
}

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
  const [menu, setMenu] = useState<Discussion | null>(null);
  const {
    openPost,
    setOpenPost,
    comments,
    commentBody,
    setCommentBody,
    editingComment,
    setEditingComment,
    busy,
    writable,
    run,
    loadComments,
    openNewPost,
    openPostEditor,
    confirmDelete,
  } = controller;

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
          <Text style={s.muted}>{posts.length} {uiCopy("bài viết")}</Text>
        </View>
      </View>
      {writable && <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Đăng bài mới")} onPress={openNewPost}
        style={({ pressed }) => [s.feedComposer, pressed && s.buttonPressed]}>
        <View style={s.authorMark}><Icon name="edit-3" size={18} color={colors.primaryDark} /></View>
        <Text style={s.feedPrompt}>{uiCopy("Chia sẻ cập nhật với nhóm…")}</Text>
        <Icon name="image" size={21} color={colors.primaryDark} />
      </Pressable>}
      <PostEditorModal controller={controller} projectName={project.name} />

      {!posts.length && <Text style={s.muted}>{uiCopy("Chưa có bài thảo luận.")}</Text>}
      {posts.map((post) => (
        <View key={post._id} style={s.card}>
          <View style={s.authorRow}>
            <View style={s.authorMark}><Text style={s.authorInitial}>{post.author?.name?.charAt(0).toUpperCase() || "?"}</Text></View>
            <View style={s.feedHeaderCopy}>
              <Text style={s.strong}>{post.author?.name || uiCopy("Thành viên dự án")}</Text>
              <Text style={s.muted}>{formatViDateTime(post.createdAt)}</Text>
            </View>
            {post.hidden && <Text style={s.muted}>{uiCopy("Đã ẩn")}</Text>}
            {writable && (idOf(post.author) === userId || project.permissions.moderate) && (
              <Pressable accessibilityRole="button" accessibilityLabel={uiCopy("Tùy chọn bài {0}", post.title)} style={s.postMore} onPress={() => setMenu(post)}>
                <Icon name="more-horizontal" size={20} />
              </Pressable>
            )}
          </View>
          <Text style={s.postTitle}>
            {post.title}
          </Text>
          {!!post.body && <Text selectable style={s.text}>{post.body}</Text>}
          <DiscussionAttachments projectId={project._id} attachments={post.attachments || []}
            onDownload={(document) => void run(() => onDownload(document), false)} />
          <Action
            icon="message-square"
            title={
              openPost === post._id
                ? uiCopy("Thu gọn bình luận ▴")
                : uiCopy("Bình luận ({0}) ▾", post.commentCount || 0)
            }
            disabled={busy}
            action={() =>
              void run(async () => {
                if (openPost === post._id) setOpenPost("");
                else {
                  setOpenPost(post._id);
                  setEditingComment(null);
                  setCommentBody("");
                  await loadComments(post._id);
                }
              }, false)
            }
          />
          {openPost === post._id && (
            <>
              <ScrollView
                accessibilityLabel={uiCopy("Bình luận của bài {0}", post.title)}
                style={s.commentScroll}
                contentContainerStyle={s.commentList}
                nestedScrollEnabled
                showsVerticalScrollIndicator
                persistentScrollbar
                keyboardShouldPersistTaps="handled"
              >
                {!comments[post._id]?.length && (
                  <Text style={s.muted}>{uiCopy("Chưa có bình luận.")}</Text>
                )}
                {(comments[post._id] || []).map((comment) => (
                  <View style={s.comment} key={comment._id}>
                    <Text style={s.text}>{comment.body}</Text>
                    <Text style={s.muted}>
                      {comment.author?.name} ·{" "}
                      {formatViDateTime(comment.createdAt)}
                    </Text>
                    {writable && (
                      <View style={s.wrap}>
                        {idOf(comment.author) === userId && (
                          <Action
                            title={uiCopy("Sửa")}
                            action={() => {
                              setEditingComment(comment);
                              setCommentBody(comment.body);
                            }}
                          />
                        )}
                        {(idOf(comment.author) === userId ||
                          project.permissions.moderate) && (
                            <Action
                              title={uiCopy("Xóa")}
                              action={() =>
                                confirmDelete(uiCopy("Xóa bình luận?"), async () => {
                                  await removeDiscussionComment(project._id, post._id, comment._id);
                                  await loadComments(post._id);
                                })
                              }
                              disabled={busy}
                            />
                          )}
                      </View>
                    )}
                  </View>
                ))}
              </ScrollView>
              {writable && (
                <>
                  <TextInput
                    style={[s.input, s.multiline]}
                    multiline
                    textAlignVertical="top"
                    value={commentBody}
                    onChangeText={setCommentBody}
                    placeholder={
                      editingComment
                        ? uiCopy("Sửa bình luận của bạn")
                        : uiCopy("Viết bình luận")
                    }
                    placeholderTextColor="#64748b"
                    maxLength={2000}
                  />
                  <Action
                    title={editingComment ? uiCopy("Lưu bình luận") : uiCopy("Gửi bình luận")}
                    disabled={busy || !commentBody.trim()}
                    action={() =>
                      void run(async () => {
                        await saveDiscussionComment(project._id, post._id, editingComment, commentBody.trim());
                        setCommentBody("");
                        setEditingComment(null);
                        await loadComments(post._id);
                      })
                    }
                  />
                  {!!editingComment && (
                    <Action
                      title={uiCopy("Hủy sửa bình luận")}
                      action={() => {
                        setEditingComment(null);
                        setCommentBody("");
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}
        </View>
      ))}
      {!!legacy.length && (
        <>
          <Text style={s.heading}>{uiCopy("Tài liệu đã tải lên trước đây")}</Text>
          {legacy.map((document) => (
            <Action
              key={document._id}
              title={`↓ ${document.name} · ${Math.ceil(document.size / 1024)} KiB`}
              action={() => void run(() => onDownload(document), false)}
              disabled={busy}
            />
          ))}
        </>
      )}
      <DialogModal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <View style={s.postMenuOverlay}>
          <Pressable style={s.menuBackdrop} accessibilityLabel={uiCopy("Đóng tùy chọn bài viết")} onPress={() => setMenu(null)} />
          {menu && <View style={s.postMenu} accessibilityViewIsModal>
            <Text style={s.strong} numberOfLines={2}>{menu.title}</Text>
            {idOf(menu.author) === userId && <Action title={uiCopy("Sửa bài")} icon="edit-3" action={() => { setMenu(null); openPostEditor(menu); }} />}
            {project.permissions.moderate && <Action title={menu.hidden ? uiCopy("Hiện lại bài") : uiCopy("Ẩn bài")} icon={menu.hidden ? "eye" : "eye-off"}
              disabled={busy} action={() => { setMenu(null); void run(() => setDiscussionHidden(project._id, menu._id, !menu.hidden)); }} />}
            <Action title={uiCopy("Xóa bài")} icon="trash-2" danger disabled={busy}
              action={() => confirmDelete(uiCopy("Xóa bài đăng?"), async () => {
                setMenu(null);
                await removeDiscussion(project._id, menu._id);
              })} />
            <Action title={uiCopy("Đóng")} icon="x" action={() => setMenu(null)} />
          </View>}
        </View>
      </DialogModal>
    </>
  );
}
