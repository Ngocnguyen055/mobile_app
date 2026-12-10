import { useUiCopy } from "../../services/language.ts";
import { useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { CrossProjectLinks, CrossProjectTask } from "../../../shared/crossProjectLinks.ts";
import { taskStatusLabels } from "../../domain/projectPolicy.ts";
import { addCrossProjectLink, getCrossProjectLinks, removeCrossProjectLink, searchCrossProjectTasks } from "../../services/api/tasks.ts";
import { styles } from "../../styles/app.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";
import { errorMessage } from "../../utils/errors.ts";

export default function TaskCrossProjectLinks({ projectId, taskId }: { projectId: string; taskId: string }) {
  const uiCopy = useUiCopy();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<CrossProjectLinks | null>(null);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<CrossProjectTask[] | null>(null);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const report = (cause: unknown) => setError(errorMessage(cause, uiCopy("Chưa tải được liên kết.")));

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError("");
    setData(null);
    void getCrossProjectLinks(projectId, taskId, controller.signal).then((rows) => {
      if (!controller.signal.aborted) setData(rows);
    }).catch((cause) => { if (!controller.signal.aborted) report(cause); });
    return () => controller.abort();
  }, [open, projectId, taskId]);

  useEffect(() => {
    if (!adding) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setError("");
      void searchCrossProjectTasks(projectId, taskId, query.trim(), controller.signal).then((rows) => {
        if (!controller.signal.aborted) setCandidates(rows);
      }).catch((cause) => { if (!controller.signal.aborted) report(cause); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [adding, projectId, query, taskId]);

  const change = async (write: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await write();
      setData(await getCrossProjectLinks(projectId, taskId));
    } catch (cause) {
      report(cause);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const linked = new Set(data?.links.map((row) => row.predecessor?._id));
  const available = candidates?.filter((row) => !linked.has(row._id));

  return (
    <View style={styles.dependencySummary}>
      <Button label={open ? uiCopy("Thu gọn liên kết liên dự án") : uiCopy("Liên kết liên dự án")} secondary disabled={busy}
        onPress={() => { setOpen(!open); setAdding(false); }} />
      {open && <>
        <Text style={styles.muted}>{uiCopy("Theo dõi mốc hoàn thành của việc ở nhánh khác.")}</Text>
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {!error && !data && <Text style={styles.muted}>{uiCopy("Đang tải liên kết…")}</Text>}
        {data?.links.map(({ _id, predecessor }) => (
          <View key={_id} style={styles.taskDependencyRow}>
            <View style={styles.taskDependencyCopy}>
              <Text style={styles.strong}>{predecessor?.title ?? uiCopy("Công việc ở nhánh khác")}</Text>
              {predecessor && <Text style={styles.muted}>{predecessor.projectName} · {uiCopy(taskStatusLabels[predecessor.status])}</Text>}
            </View>
            {data.editable && <Button label={uiCopy("Gỡ")} secondary disabled={busy} onPress={() => void change(() => removeCrossProjectLink(projectId, taskId, _id))} />}
          </View>
        ))}
        {data && !data.links.length && !adding && <Text style={styles.muted}>{uiCopy("Chưa có công việc liên kết.")}</Text>}
        {data?.editable && <Button label={adding ? uiCopy("Đóng danh sách") : uiCopy("Thêm liên kết")} secondary disabled={busy}
          onPress={() => { setAdding(!adding); setCandidates(null); }} />}
        {adding && <>
          <TextInput accessibilityLabel={uiCopy("Tìm tên công việc ở nhánh khác")} placeholder={uiCopy("Tìm tên công việc")} placeholderTextColor={colors.textSoft}
            value={query} onChangeText={(text) => { setQuery(text); setCandidates(null); }} style={styles.input} />
          {!error && !available && <Text style={styles.muted}>{uiCopy("Đang tìm công việc…")}</Text>}
          {available?.length === 0 && <Text style={styles.muted}>{uiCopy("Không tìm thấy công việc phù hợp.")}</Text>}
          {available?.map((source) => (
            <View key={source._id} style={styles.taskDependencyRow}>
              <View style={styles.taskDependencyCopy}>
                <Text style={styles.strong}>{source.title}</Text>
                <Text style={styles.muted}>{source.projectName} · {uiCopy(taskStatusLabels[source.status])}</Text>
              </View>
              <Button label={uiCopy("Thêm")} secondary disabled={busy}
                onPress={() => void change(() => addCrossProjectLink(projectId, taskId, source))} />
            </View>
          ))}
        </>}
      </>}
    </View>
  );
}
