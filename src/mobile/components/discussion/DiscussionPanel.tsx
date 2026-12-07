import Icon, { type IconName } from "../ui/Icon.tsx";
import { useState } from "react";
import {
  Modal,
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
          <Text accessibilityRole="header" style={s.heading}>Thảo luận</Text>
          <Text style={s.muted}>{posts.length} bài viết</Text>
        </View>
        {writable && <Pressable
          accessibilityRole="button"
          onPress={openNewPost}
          style={({ pressed }) => [
            s.createPostButton,
            pressed && s.buttonPressed,
          ]}
        >
          <Icon name="edit-3" size={17} color={colors.onWorkspace} />
          <Text style={s.createPostText}>Đăng bài mới</Text>
        </Pressable>}
      </View>
      <PostEditorModal controller={controller} projectName={project.name} />

      {!posts.length && <Text style={s.muted}>Chưa có bài thảo luận.</Text>}
      {posts.map((post) => (
        <View key={post._id} style={s.card}>
          <View style={s.authorRow}>
            <View style={s.authorMark}><Text style={s.authorInitial}>{post.author?.name?.charAt(0).toUpperCase() || "?"}</Text></View>
            <View style={s.feedHeaderCopy}>
              <Text style={s.strong}>{post.author?.name || "Thành viên dự án"}</Text>
              <Text style={s.muted}>{formatViDateTime(post.createdAt)}</Text>
            </View>
            {post.hidden && <Text style={s.muted}>Đã ẩn</Text>}
            {writable && (idOf(post.author) === userId || project.permissions.moderate) && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Tùy chọn bài ${post.title}`} style={s.postMore} onPress={() => setMenu(post)}>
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
                ? "Thu gọn bình luận ▴"
                : `Bình luận (${post.commentCount || 0}) ▾`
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
                accessibilityLabel={`Bình luận của bài ${post.title}`}
                style={s.commentScroll}
                contentContainerStyle={s.commentList}
                nestedScrollEnabled
                showsVerticalScrollIndicator
                persistentScrollbar
                keyboardShouldPersistTaps="handled"
              >
                {!comments[post._id]?.length && (
                  <Text style={s.muted}>Chưa có bình luận.</Text>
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
                            title="Sửa"
                            action={() => {
                              setEditingComment(comment);
                              setCommentBody(comment.body);
                            }}
                          />
                        )}
                        {(idOf(comment.author) === userId ||
                          project.permissions.moderate) && (
                            <Action
                              title="Xóa"
                              action={() =>
                                confirmDelete("Xóa bình luận?", async () => {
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
                        ? "Sửa bình luận của bạn"
                        : "Viết bình luận"
                    }
                    placeholderTextColor="#64748b"
                    maxLength={2000}
                  />
                  <Action
                    title={editingComment ? "Lưu bình luận" : "Gửi bình luận"}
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
                      title="Hủy sửa bình luận"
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
          <Text style={s.heading}>Tài liệu đã tải lên trước đây</Text>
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
      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <View style={s.postMenuOverlay}>
          <Pressable style={s.menuBackdrop} accessibilityLabel="Đóng tùy chọn bài viết" onPress={() => setMenu(null)} />
          {menu && <View style={s.postMenu} accessibilityViewIsModal>
            <Text style={s.strong} numberOfLines={2}>{menu.title}</Text>
            {idOf(menu.author) === userId && <Action title="Sửa bài" icon="edit-3" action={() => { setMenu(null); openPostEditor(menu); }} />}
            {project.permissions.moderate && <Action title={menu.hidden ? "Hiện lại bài" : "Ẩn bài"} icon={menu.hidden ? "eye" : "eye-off"}
              disabled={busy} action={() => { setMenu(null); void run(() => setDiscussionHidden(project._id, menu._id, !menu.hidden)); }} />}
            <Action title="Xóa bài" icon="trash-2" danger disabled={busy}
              action={() => { setMenu(null); setTimeout(() => confirmDelete("Xóa bài đăng?", () => removeDiscussion(project._id, menu._id)), 200); }} />
            <Action title="Đóng" icon="x" action={() => setMenu(null)} />
          </View>}
        </View>
      </Modal>
    </>
  );
}
