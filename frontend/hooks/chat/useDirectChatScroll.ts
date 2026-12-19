import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from "react-native";
import type { StoredMessage } from "../../domain/chat.ts";
import { directMessagesForContact, hasNewDirectIncomingMessage } from "../../domain/directChatPolicy.ts";

const latestThreshold = 64;
const visiblePosition = { minIndexForVisible: 0 };

export function useDirectChatScroll(
  contactId: string | undefined,
  currentUserId: string,
  messages: StoredMessage[],
  scroll: RefObject<ScrollView | null>,
) {
  const rows = useMemo(() => contactId ? directMessagesForContact(messages, currentUserId, contactId) : [],
    [messages, currentUserId, contactId]);
  const [newMessagesContact, setNewMessagesContact] = useState<string>();
  const [following, setFollowing] = useState(true);
  const position = useRef({ contactId, rows, following: true, positioned: false });

  useLayoutEffect(() => {
    const current = position.current;
    if (current.contactId !== contactId) {
      position.current = { contactId, rows, following: true, positioned: false };
      setFollowing(true);
      setNewMessagesContact(undefined);
      return;
    }
    if (contactId && !current.following && hasNewDirectIncomingMessage(current.rows, rows, contactId)) {
      setNewMessagesContact(contactId);
    }
    current.rows = rows;
  }, [contactId, rows]);

  const scrollToLatest = () => {
    const current = position.current;
    if (contactId !== current.contactId || !current.following || !current.rows.length) return;
    scroll.current?.scrollToEnd({ animated: false });
    current.positioned = true;
  };

  const trackScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const current = position.current;
    if (contactId !== current.contactId || !current.positioned) return;
    const { contentSize, layoutMeasurement, contentOffset } = nativeEvent;
    current.following = contentSize.height - layoutMeasurement.height - contentOffset.y <= latestThreshold;
    setFollowing(current.following);
    if (current.following) setNewMessagesContact(undefined);
  };

  const jumpToLatest = () => {
    position.current.following = true;
    setFollowing(true);
    setNewMessagesContact(undefined);
    scrollToLatest();
  };

  return {
    rows,
    following,
    onJumpToLatest: contactId && newMessagesContact === contactId ? jumpToLatest : undefined,
    scrollProps: contactId ? {
      maintainVisibleContentPosition: visiblePosition,
      onContentSizeChange: scrollToLatest,
      onLayout: scrollToLatest,
      onScroll: trackScroll,
      scrollEventThrottle: 16,
    } : undefined,
  };
}

