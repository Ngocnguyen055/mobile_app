import { useUiCopy } from "../../services/language.ts";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import type { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import { addProjectMembers } from "../../services/api/projects.ts";
import { styles } from "../../styles/app.ts";
import { styles as management } from "../../styles/projectManagement.ts";
import { colors } from "../../styles/theme.ts";
import type { User } from "../../types/api.ts";
import Button from "../ui/Button.tsx";
import Icon from "../ui/Icon.tsx";

export default function ChildMemberPicker({ projectId, members, rootMembers, loaded, busy, run }: {
  projectId: string;
  members: User[];
  rootMembers: User[];
  loaded: boolean;
  busy: boolean;
  run: ReturnType<typeof useProjectManagement>["run"];
}) {
  const uiCopy = useUiCopy();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const present = new Set(members.map((user) => user._id));
  const candidates = rootMembers.filter((user) => !present.has(user._id));
  const keyword = query.trim().toLocaleLowerCase("vi");
  const matches = candidates.filter((user) => `${user.name} ${user.email}`.toLocaleLowerCase("vi").includes(keyword));
  const adding = selected.filter((id) => !present.has(id));

  return (
    <View style={management.card}>
      <Button label={open ? uiCopy("Đóng danh sách") : uiCopy("Thêm thành viên")} secondary onPress={() => setOpen(!open)} disabled={busy} />
      {open && <>
        <Text style={styles.muted}>{uiCopy("Chọn thành viên từ dự án tổng để thêm ngay.")}</Text>
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder={uiCopy("Tìm tên hoặc email")}
          placeholderTextColor={colors.textSoft} accessibilityLabel={uiCopy("Tìm thành viên dự án tổng")} />
        {!matches.length && <Text style={styles.muted}>
          {!loaded ? uiCopy("Đang tải danh sách…") : candidates.length ? uiCopy("Không tìm thấy thành viên phù hợp.") : uiCopy("Tất cả thành viên đã có trong dự án con.")}
        </Text>}
        {matches.map((user) => {
          const checked = selected.includes(user._id);
          return (
            <Pressable key={user._id} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: busy }}
              disabled={busy} style={[{ flexDirection: "row", alignItems: "center", minHeight: 48, gap: 8, padding: 8 }, checked && { backgroundColor: colors.primarySoft }]}
              onPress={() => setSelected((current) => checked ? current.filter((id) => id !== user._id) : [...current, user._id])}>
              <View style={styles.contactText}>
                <Text style={styles.strong}>{user.name}</Text>
                <Text style={styles.muted}>{user.email}</Text>
              </View>
              <Icon name={checked ? "check-circle" : "plus"} color={colors.primaryDark} size={20} />
            </Pressable>
          );
        })}
        <Button label={busy ? uiCopy("Đang thêm…") : uiCopy("Thêm {0} người", adding.length)} disabled={busy || !adding.length || adding.length > 200}
          onPress={() => void run(async () => {
            await addProjectMembers(projectId, adding);
            setSelected([]);
            setQuery("");
            setOpen(false);
          })} />
      </>}
    </View>
  );
}
