import { useUiCopy } from "../../services/language.ts";
import Icon from "../ui/Icon.tsx";
import { Pressable, Text, View } from "react-native";
import type { ChatAttachment } from "../../domain/chat.ts";
import { styles } from "../../styles/app.ts";
import CachedChatImage from "./CachedChatImage.tsx";

export default function ChannelMessageAttachments({
  attachments,
  currentUserId,
  onDownload,
}: {
  attachments?: ChatAttachment[];
  currentUserId: string;
  onDownload: (attachment: ChatAttachment) => void;
}) {
  const uiCopy = useUiCopy();
  return (
    <>
      {attachments?.map((attachment) => {
        const image = attachment.mime.startsWith("image/");
        return (
          <Pressable
            key={attachment.id}
            accessibilityRole="button"
            accessibilityLabel={`${image ? uiCopy("Mở ảnh") : uiCopy("Mở tệp")} ${attachment.name}`}
            onPress={() => onDownload(attachment)}
            style={image ? undefined : [styles.fileAttachment, { minWidth: 0 }]}
          >
            {image ? (
              <>
                <CachedChatImage
                  attachment={attachment}
                  currentUserId={currentUserId}
                  resizeMode="cover"
                  style={[styles.chatImage, { maxWidth: "100%" }]}
                />
                <Text numberOfLines={1} style={styles.attachmentName}>{attachment.name}</Text>
              </>
            ) : (
              <>
                <Icon name="file-text" size={19} />
                <View style={styles.contactText}>
                  <Text numberOfLines={2} style={styles.attachmentName}>{attachment.name}</Text>
                  <Text style={styles.messageMeta}>{Math.ceil(attachment.size / 1024)} KiB</Text>
                </View>
              </>
            )}
          </Pressable>
        );
      })}
    </>
  );
}
