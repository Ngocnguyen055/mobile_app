import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useUiCopy } from "../../services/language.ts";
import { styles as s } from "../../styles/discussion.ts";
import type { Discussion, DocumentRow } from "../../types/api.ts";
import { formatViDateTime } from "../../utils/calendar.ts";
import DiscussionAttachments from "./DiscussionAttachments.tsx";

export function DiscussionAvatar({ name, small = false }: { name?: string; small?: boolean }) {
  const initials = name?.trim().split(/\s+/).slice(-2).map((word) => word[0]).join("").toUpperCase();
  return <View style={[s.authorMark, small && s.commentAvatar]} importantForAccessibility="no">
    <Text style={[s.authorInitial, small && s.commentInitial]}>{initials || "?"}</Text>
  </View>;
}

export default function DiscussionPost({ post, projectId, onDownload, action }: {
  post: Discussion;
  projectId: string;
  onDownload: (file: DocumentRow) => void;
  action?: ReactNode;
}) {
  const uiCopy = useUiCopy();
  return <>
    <View style={s.authorRow}>
      <DiscussionAvatar name={post.author?.name} />
      <View style={s.feedHeaderCopy}>
        <Text style={s.authorName}>{post.author?.name || uiCopy("Thành viên dự án")}</Text>
        <Text style={s.muted}>{formatViDateTime(post.createdAt)}</Text>
      </View>
      {post.hidden && <Text style={s.muted}>{uiCopy("Đã ẩn")}</Text>}
      {action}
    </View>
    <Text accessibilityRole="header" style={s.postTitle}>{post.title}</Text>
    {!!post.body && <Text selectable style={s.text}>{post.body}</Text>}
    <DiscussionAttachments projectId={projectId} attachments={post.attachments || []} onDownload={onDownload} />
  </>;
}
