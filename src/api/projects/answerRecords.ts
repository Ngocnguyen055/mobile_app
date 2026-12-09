import { ChatGroupRecord, ChatMessageRecord, Comment, Discussion, Document, Event, Task } from "../models.ts";
import { idOf, projectMemberIds, type ProjectAccess } from "../projectAccess.ts";
import type { ProjectAnswerSource } from "../../shared/projectAnswers.ts";
import { answerDate, normalizeQuestion, type AnswerLanguage } from "./answerFacts.ts";
import { taskScopeFilter } from "./answerWork.ts";
import type { Types } from "mongoose";

type Options = {
  keyword: string;
  taskFilter: Record<string, unknown> | null;
  taskProjects?: readonly { _id: Types.ObjectId; name: string }[];
  eventFilter: Record<string, unknown> | null;
  searchConversations: boolean;
  conversationKind?: "post" | "file" | "message";
  linksOnly?: boolean;
  authorId?: string;
  authoredAfter?: Date;
  authoredBefore?: Date;
  channel?: string;
  contentPattern?: RegExp;
  sortTasksByDue?: boolean;
  sortEventsByStart?: boolean;
};

export async function loadProjectAnswerRecords(access: ProjectAccess, userId: string, language: AnswerLanguage, options: Options) {
  const { project, permissions } = access;
  const { keyword, taskFilter, taskProjects = [project], eventFilter, searchConversations, conversationKind, contentPattern,
    sortTasksByDue, sortEventsByStart, linksOnly, authorId, authoredAfter, authoredBefore, channel } = options;
  const scope = { project: project._id };
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  const visibility = permissions.moderate ? scope : { ...scope, $or: [{ hidden: { $ne: true } }, { author: userId }] };
  const includePosts = searchConversations && (!conversationKind || conversationKind === "post");
  const includeFiles = searchConversations && !linksOnly && (!conversationKind || conversationKind === "file");
  const isChatMember = searchConversations && conversationKind !== "post" && projectMemberIds(project).includes(userId);
  const textMatches = (...fields: string[]) => contentPattern
    ? { $and: [{ $or: fields.map((field) => ({ [field]: contentPattern })) }] }
    : {};
  const authoredAt = { ...(authoredAfter && { $gte: authoredAfter }), ...(authoredBefore && { $lt: authoredBefore }) };
  const hasAuthoredDate = !!(authoredAfter || authoredBefore);
  const authored = {
    ...(authorId && { author: authorId }),
    ...(hasAuthoredDate && { createdAt: authoredAt }),
  };
  const urlPattern = /https?:\/\//iu;
  const extract = (text: string, maxLength: number) => {
    const match = contentPattern?.exec(text);
    if (!match?.index || match.index < maxLength / 2) return text.slice(0, maxLength);
    const from = match.index - Math.floor(maxLength / 3);
    return `…${text.slice(from, from + maxLength - 1)}`;
  };
  const [tasks, events, posts, postIds, groups] = await Promise.all([
    taskFilter === null ? [] : Task.find({ ...taskFilter, ...taskScopeFilter(taskProjects), ...textMatches("title", "description") })
      .select(`project title description status dueAt startsAt updatedAt completedAt assignee${linksOnly ? " submission" : ""}`).populate("assignee", "name")
      .sort(sortTasksByDue ? { dueAt: 1 } : { updatedAt: -1 }).limit(180).lean(),
    eventFilter === null ? [] : Event.find({ ...eventFilter, ...scope, ...textMatches("title", "note", "location") }).select("title note location startsAt allDay kind")
      .sort(sortEventsByStart ? { startsAt: 1 } : { updatedAt: -1 }).limit(100).lean(),
    includePosts ? Discussion.find({ ...visibility, ...(!linksOnly && authored) }).select("title body author createdAt")
      .sort(linksOnly ? { createdAt: -1 } : { updatedAt: -1 }).limit(100).lean() : [],
    includeFiles ? Discussion.distinct("_id", visibility) : [],
    isChatMember ? ChatGroupRecord.find({ ...scope, deletedAt: null }).select("groupId name").lean() : [],
  ]);
  const names = new Map(groups.map((group) => [group.groupId, group.name]));
  if (project.chatGroupId && isChatMember) names.set(project.chatGroupId, t("Chung", "General"));
  const channelIds = [...names].filter(([, name]) => {
    if (channel) {
      const label = normalizeQuestion(channel.replace(/^#/u, ""));
      return normalizeQuestion(name) === label || access.project.chatGroupId && ["general", "chung"].includes(label) &&
        ["general", "chung"].includes(normalizeQuestion(name));
    }
    const escaped = normalizeQuestion(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:\\b(?:kenh|channel) ["“#]*|#)${escaped}(?![\\p{L}\\p{N}])`, "u").test(keyword);
  }).map(([groupId]) => groupId);
  const explicitChannel = /\b(?:kenh|channel)\s+["“#]*[\p{L}\p{N}]|#[\p{L}\p{N}]/u.test(keyword);
  const messageChannels = channelIds.length || channel || explicitChannel && linksOnly ? channelIds : [...names.keys()];
  const [files, comments, messages] = await Promise.all([
    includeFiles ? Document.find({ ...scope, $or: [{ post: null }, { post: { $in: postIds } }], ...textMatches("name"),
      ...(authorId && { uploader: authorId }), ...(hasAuthoredDate && { createdAt: authoredAt }) })
      .select("name createdAt").sort({ createdAt: -1 }).limit(120).lean() : [],
    posts.length ? Comment.find({ ...scope, post: { $in: posts.map((post) => post._id) }, ...authored })
      .select("post body createdAt").sort({ createdAt: -1 }).limit(160).lean() : [],
    messageChannels.length ? ChatMessageRecord.find({
      ...scope,
      groupId: { $in: messageChannels },
      $or: [{ sender: userId }, { receiver: userId }],
      recalledAt: null,
      hiddenFor: { $ne: userId },
      ...(authorId && { sender: authorId }),
      ...(hasAuthoredDate && { timestamp: { ...(authoredAfter && { $gte: +authoredAfter }), ...(authoredBefore && { $lt: +authoredBefore }) } }),
      ...(linksOnly && { body: urlPattern }),
      ...(contentPattern && conversationKind !== "file" && { $and: [{ $or: [{ body: contentPattern }, { "attachments.0": { $exists: true } }] }] }),
    }).select("groupId messageId sender body attachments timestamp").populate<{ attachments: { name: string }[] }>({
      path: "attachments", select: "name", match: { ...scope, groupId: { $in: messageChannels } },
    }).sort({ timestamp: -1 }).limit(180).lean() : [],
  ]);
  const commentsByPost = new Map<string, string[]>();
  for (const comment of comments) {
    const post = idOf(comment.post);
    const bodies = commentsByPost.get(post) ?? [];
    if (bodies.length < 4) bodies.push(comment.body.slice(0, 250));
    commentsByPost.set(post, bodies);
  }
  const channelMessages = new Map(messages.map((message) => [`${message.sender}:${message.messageId}`, message]));
  const taskStates = {
    todo: t("Cần làm", "To do"), doing: t("Đang làm", "In progress"), review: t("Chờ duyệt", "In review"),
    changes: t("Cần sửa", "Changes requested"), done: t("Hoàn thành", "Done"),
  };
  const records: ProjectAnswerSource[] = [
    ...tasks.map((task): ProjectAnswerSource => ({
      id: idOf(task._id), kind: "task", title: task.title, projectId: idOf(task.project) || idOf(project._id),
      excerpt: [
        taskProjects.length > 1 && taskProjects.find((item) => idOf(item._id) === idOf(task.project))?.name,
        task.assignee && "name" in task.assignee
          ? t(`Người thực hiện: ${task.assignee.name}`, `Assignee: ${task.assignee.name}`)
          : t("Chưa phân công", "Unassigned"),
        taskStates[task.status],
        task.startsAt && t(`Bắt đầu: ${answerDate(task.startsAt, language, true)}`, `Starts: ${answerDate(task.startsAt, language, true)}`),
        task.dueAt && t(`Hạn chót: ${answerDate(task.dueAt, language, true)}`, `Due: ${answerDate(task.dueAt, language, true)}`),
        task.completedAt && t(`Hoàn thành: ${answerDate(task.completedAt, language, true)}`, `Completed: ${answerDate(task.completedAt, language, true)}`),
        task.description && extract(task.description, 500),
      ].filter(Boolean).join(" · ").slice(0, 760),
    })),
    ...events.map((event): ProjectAnswerSource => ({
      id: idOf(event._id), kind: "event", title: event.title, projectId: idOf(project._id),
      excerpt: [
        event.kind === "project_deadline" ? t("Mốc deadline dự án", "Project deadline") : t("Sự kiện lịch dự án", "Project calendar event"),
        answerDate(event.startsAt, language, !event.allDay), event.location, event.note && extract(event.note, 450),
      ].filter(Boolean).join(" · ").slice(0, 700),
    })),
    ...posts.map((post): ProjectAnswerSource => ({
      id: idOf(post._id), kind: "post", title: post.title, projectId: idOf(project._id),
      excerpt: [extract(post.body, 450), ...(commentsByPost.get(idOf(post._id)) ?? []).map((body) => t(`Bình luận: ${body}`, `Comment: ${body}`))].filter(Boolean).join("\n").slice(0, 900),
    })),
    ...files.map((file): ProjectAnswerSource => ({
      id: idOf(file._id), kind: "file", title: file.name, projectId: idOf(project._id),
      excerpt: t("Tệp trong dự án", "Project file") + (file.createdAt ? ` · ${answerDate(file.createdAt, language)}` : ""),
    })),
    ...[...channelMessages.values()].flatMap((message): ProjectAnswerSource[] => {
      if (!message.groupId) return [];
      const channel = "#" + names.get(message.groupId);
      const attached = message.attachments.map((file) => file.name).join(", ");
      return [{
        id: idOf(message._id), kind: "message", channelId: message.groupId, projectId: idOf(project._id),
        title: attached ? `${attached} · ${channel}` : channel, excerpt: extract(message.body, 700),
      }];
    }),
  ];
  return { tasks, events, posts, records, files, messages, comments, channelIds, taskStates };
}
