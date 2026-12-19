import { useLanguage, useUiCopy } from "../../services/language.ts";
import { Pressable, Text, TextInput, View } from "react-native";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";
import IconButton from "../ui/IconButton.tsx";
import { colors } from "../../styles/theme.ts";
import { styles } from "../../styles/app.ts";
import type { Project } from "../../types/api.ts";
import { filterProjects } from "../../utils/projectList.ts";

export default function ProjectChatDirectory({
  projects,
  unreadProjectIds,
  query,
  onQueryChange,
  onOpenProject,
}: {
  projects: Project[];
  unreadProjectIds: ReadonlySet<string>;
  query: string;
  onQueryChange: (value: string) => void;
  onOpenProject: (projectId: string) => void;
}) {
  const uiCopy = useUiCopy();
  const { t } = useLanguage();
  const sorted = filterProjects(projects, query).sort((a, b) =>
    Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, "vi"),
  );
  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>{uiCopy("Không gian dự án")}</Text>
      {!!projects.length && (
        <View style={[styles.projectSearchBox, styles.directorySearch]}>
          <Icon name="search" size={18} color={colors.primaryDark} />
          <TextInput
            accessibilityLabel={uiCopy("Tìm kênh theo tên dự án")}
            autoCorrect={false}
            placeholder={uiCopy("Tìm theo tên dự án")}
            placeholderTextColor={colors.textSoft}
            returnKeyType="search"
            value={query}
            onChangeText={onQueryChange}
            style={styles.projectSearchInput}
          />
          {!!query && <IconButton icon="x" label={uiCopy("Xóa từ khóa tìm kênh")} onPress={() => onQueryChange("")} />}
        </View>
      )}
      {!projects.length && <EmptyState icon="hash" title={uiCopy("Bạn chưa tham gia dự án nào")} />}
      {!!projects.length && !sorted.length && (
        <EmptyState icon="search" title={uiCopy("Không tìm thấy dự án")} action={{ label: uiCopy("Xóa từ khóa"), onPress: () => onQueryChange("") }} />
      )}
      {sorted.map((project) => (
        <Pressable
          key={project._id}
          accessibilityRole="button"
          accessibilityLabel={uiCopy("Mở kênh chat dự án {0}", project.name) +
            (unreadProjectIds.has(project._id) ? t(", có tin nhắn chưa xem", ", unread messages") : "")}
          onPress={() => onOpenProject(project._id)}
          style={({ pressed }) => [styles.contactCard, pressed && styles.pressed]}
        >
          <View style={styles.contactAvatar}>
            <Icon name="hash" color={colors.primaryDark} />
          </View>
          <View style={styles.contactText}>
            <Text style={styles.strong}>{project.name}</Text>
            <Text style={styles.muted}>{project.archived ? uiCopy("Đã lưu trữ · Chỉ xem") : project.myRole === "OWNER" ? uiCopy("Dự án của bạn") : uiCopy("Dự án bạn tham gia")}</Text>
          </View>
          {unreadProjectIds.has(project._id) && <View style={styles.chatUnreadDot} />}
          <Icon name="chevron-right" size={18} />
        </Pressable>
      ))}
    </>
  );
}
