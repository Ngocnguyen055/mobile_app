import { useRef, useState } from "react";
import {
  type ChatGroup,
  type StoredMessage
} from "../../domain/chat.ts";
import { MobileStore } from "../../services/local.ts";
import type { ChatContact } from "../../types/api.ts";
export function useChatState() {
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [group, setGroupState] = useState<ChatGroup | null>(null);
  const [messageBody, setMessageBodyState] = useState("");
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [chatContacts, setChatContacts] = useState<ChatContact[]>([]);
  const [chatContactsLoading, setChatContactsLoading] = useState(false);
  const [chatContactsReady, setChatContactsReady] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [chatSearchResults, setChatSearchResults] = useState<ChatContact[]>([]);
  const [chatSearchStatus, setChatSearchStatus] = useState<"idle" | "loading" | "results" | "error">("idle");
  const chatSearchRequest = useRef<AbortController | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [directContact, setDirectContactState] = useState<ChatContact | null>(null);
  const [directMessages, setDirectMessages] = useState<StoredMessage[]>([]);
  const [directMessageBody, setDirectMessageBodyState] = useState("");
  const [directOpening, setDirectOpening] = useState(false);
  const [directSending, setDirectSending] = useState(false);
  const [directUploading, setDirectUploading] = useState(false);
  const [groupUploading, setGroupUploading] = useState(false);
  const [groupConversationOpen, setGroupConversationOpen] = useState(false);
  const [directInfoVisible, setDirectInfoVisible] = useState(false);
  const directSendingRef = useRef(false);
  const groupRef = useRef<ChatGroup | null>(null);
  const groupDrafts = useRef(new Map<string, string>());
  const store = useRef<MobileStore | null>(null);
  const directContactRef = useRef<ChatContact | null>(null);
  const directDrafts = useRef(new Map<string, string>());
  const directOpenRequest = useRef(0);
  const chatSyncTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const chatSyncing = useRef(false);
  const onIncoming = useRef<(messages: StoredMessage[]) => void>(() => {});

  const setDirectContact = (contact: ChatContact | null) => {
    if (contact?.id !== directContactRef.current?.id)
      setDirectMessageBodyState(contact ? directDrafts.current.get(contact.id) ?? "" : "");
    directContactRef.current = contact;
    setDirectContactState(contact);
  };

  const setDirectMessageBody = (value: string) => {
    const id = directContactRef.current?.id;
    if (id) {
      if (value) directDrafts.current.set(id, value);
      else directDrafts.current.delete(id);
    }
    setDirectMessageBodyState(value);
  };

  const clearDirectDraft = (contactId: string, submitted?: string) => {
    if (submitted !== undefined && directDrafts.current.get(contactId) !== submitted) return;
    directDrafts.current.delete(contactId);
    if (directContactRef.current?.id === contactId) setDirectMessageBodyState("");
  };

  const setGroup = (next: ChatGroup | null) => {
    if (next?.id !== groupRef.current?.id)
      setMessageBodyState(next ? groupDrafts.current.get(next.id) ?? "" : "");
    groupRef.current = next;
    setGroupState(next);
  };

  const setMessageBody = (value: string) => {
    const id = groupRef.current?.id;
    if (id) groupDrafts.current.set(id, value);
    setMessageBodyState(value);
  };

  const clearSentGroupDraft = (groupId: string, submitted: string) => {
    if (groupDrafts.current.get(groupId) !== submitted) return;
    groupDrafts.current.delete(groupId);
    if (groupRef.current?.id === groupId) setMessageBodyState("");
  };

  const setProjectGroups = (rows: ChatGroup[]) => {
    setGroups(rows);
    const current = groupRef.current;
    const selected =
      rows.find((row) => row.id === current?.id) ||
      rows.find((row) => row.isDefault) ||
      rows[0] ||
      null;
    setGroup(selected);
    return selected;
  };

  const disposeChat = () => {
    directOpenRequest.current += 1;
    chatSearchRequest.current?.abort();
    chatSearchRequest.current = null;
    if (chatSyncTimer.current) clearInterval(chatSyncTimer.current);
    chatSyncTimer.current = null;
    chatSyncing.current = false;
    store.current = null;
    directContactRef.current = null;
  };

  const resetChatState = () => {
    disposeChat();
    setMessages([]);
    setGroups([]);
    groupDrafts.current.clear();
    directDrafts.current.clear();
    setGroup(null);
    setLogs([]);
    setChatContacts([]);
    setChatContactsReady(false);
    setChatSearch("");
    setChatSearchResults([]);
    setChatSearchStatus("idle");
    setBlockedUserIds([]);
    setDirectContact(null);
    setDirectMessages([]);
    setDirectMessageBodyState("");
    directSendingRef.current = false;
    setDirectSending(false);
    setDirectUploading(false);
    setGroupUploading(false);
    setGroupConversationOpen(false);
    setDirectInfoVisible(false);
  };

  return {
    groups,
    setGroups,
    group,
    setGroupState,
    messageBody,
    setMessageBody,
    clearSentGroupDraft,
    messages,
    setMessages,
    logs,
    setLogs,
    chatContacts,
    setChatContacts,
    chatContactsLoading,
    setChatContactsLoading,
    chatContactsReady,
    setChatContactsReady,
    chatSearch,
    setChatSearch,
    chatSearchResults,
    setChatSearchResults,
    chatSearchRequest,
    chatSearchStatus,
    setChatSearchStatus,
    blockedUserIds,
    setBlockedUserIds,
    directContact,
    setDirectContact,
    directMessages,
    setDirectMessages,
    directMessageBody,
    setDirectMessageBody,
    clearDirectDraft,
    directOpening,
    setDirectOpening,
    directSending,
    setDirectSending,
    directUploading,
    setDirectUploading,
    groupUploading,
    setGroupUploading,
    groupConversationOpen,
    setGroupConversationOpen,
    directInfoVisible,
    setDirectInfoVisible,
    directSendingRef,
    groupRef,
    store,
    directContactRef,
    directOpenRequest,
    chatSyncTimer,
    chatSyncing,
    onIncoming,
    setGroup,
    setProjectGroups,
    disposeChat,
    resetChatState,
  };
}
