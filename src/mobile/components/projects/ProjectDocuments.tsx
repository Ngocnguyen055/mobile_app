import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import type { DocumentRow } from "../../types/api.ts";
import EmptyState from "../ui/EmptyState.tsx";
import Icon from "../ui/Icon.tsx";

export default function ProjectDocuments({ documents, onOpen }: {
  documents: DocumentRow[];
  onOpen: (document: DocumentRow) => void;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const visible = documents.filter((file) => file.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <View style={s.page}>
    <View style={s.header}>
      <Text accessibilityRole="header" style={s.title}>{t("Tài liệu dự án", "Project files")}</Text>
      <Text style={s.secondary}>{documents.length} {t("tệp", "files")}</Text>
    </View>
    <TextInput accessibilityLabel={t("Tìm tệp theo tên", "Find a file by name")} value={query} onChangeText={setQuery}
      placeholder={t("Tìm tệp theo tên", "Find a file by name")} style={s.input} placeholderTextColor={colors.textSoft} />
    {!visible.length && <EmptyState icon="folder" title={query ? t("Không tìm thấy tệp", "No matching files") : t("Chưa có tài liệu", "No project files yet")} />}
    {!!visible.length && <View style={s.list}>
      {visible.map((file) => <Pressable key={file._id} accessibilityRole="button" style={s.row} onPress={() => onOpen(file)}>
        <Icon name={file.mime.startsWith("image/") ? "image" : "file-text"} color={colors.primaryDark} size={20} />
        <Text style={s.name} numberOfLines={2}>{file.name}</Text>
        <Text style={s.secondary}>{Math.ceil(file.size / 1024)} KB</Text>
        <Icon name="chevron-right" size={16} />
      </Pressable>)}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  page: { gap: 12, flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  secondary: { color: colors.textSoft, fontSize: 12 },
  input: { backgroundColor: colors.surface, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, paddingHorizontal: 12 },
  list: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: "hidden" },
  row: { backgroundColor: colors.surface, minHeight: 54, flexDirection: "row", padding: 10, alignItems: "center", gap: 10, borderBottomWidth: 1, borderColor: colors.border },
  name: { flex: 1, minWidth: 0, color: colors.text, fontWeight: "600" },
});
