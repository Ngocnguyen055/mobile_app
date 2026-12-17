import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { AssistantEventDraft } from "../../../shared/projectAnswers.ts";
import { translateSystemCopy, useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import Button from "../ui/Button.tsx";

export default function EventProposal({ draft: original, alternative, useAlternative, onToggle, status, onConfirm, onFinish }: {
  draft: AssistantEventDraft; status?: "saved" | "cancelled";
  alternative?: Pick<AssistantEventDraft, "startsAt" | "endsAt">;
  useAlternative?: boolean;
  onToggle: () => void;
  onConfirm: (draft: AssistantEventDraft) => Promise<void>;
  onFinish: (status: "saved" | "cancelled") => void;
}) {
  const { t, language } = useLanguage();
  const draft = useAlternative && alternative ? { ...original, ...alternative } : original;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const format = new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  });
  const save = async () => {
    if (pending.current || status) return;
    if (Date.parse(draft.startsAt) <= Date.now()) {
      setError(t("Giờ này đã qua. Hãy yêu cầu bản nháp mới.", "This time has passed. Ask for a new draft."));
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(draft);
      onFinish("saved");
    } catch (cause) {
      setError(cause instanceof Error ? translateSystemCopy(language, cause.message) :
        t("Chưa xác nhận được kết quả. Thử lại trên bản nháp này.", "Could not confirm the result. Retry this draft."));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const reminder = draft.reminderOffsets[0] / 60000;
  return <View style={s.block}>
    <Text selectable style={s.title}>{draft.title}</Text>
    <Text accessibilityLiveRegion="polite" style={s.detail}>{format.format(new Date(draft.startsAt))} – {format.format(new Date(draft.endsAt))} · GMT+7</Text>
    {!!draft.location && <Text style={s.detail}>{draft.location}</Text>}
    <Text style={s.detail}>{reminder ? t("Nhắc trước " + reminder + " phút", "Remind " + reminder + " minutes before")
      : t("Không đặt lời nhắc", "No reminder")}</Text>
    {status ? <Text accessibilityLiveRegion="polite" style={s.done}>{status === "saved"
      ? t("Đã thêm vào lịch", "Added to calendar") : t("Đã hủy bản nháp", "Draft cancelled")}</Text> :
      <>
        {alternative && <Button quiet disabled={busy}
          label={useAlternative ? t("Quay lại giờ ban đầu", "Use original time") : t("Dùng giờ trống đề xuất", "Use suggested time")}
          onPress={() => { setError(""); onToggle(); }} />}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <View style={s.actions}>
          <Button disabled={busy} label={busy ? t("Đang lưu…", "Saving…") : t("Xác nhận tạo lịch", "Confirm event")} onPress={() => void save()} />
          <Button quiet disabled={busy} label={t("Hủy", "Cancel")} onPress={() => onFinish("cancelled")} />
        </View>
      </>}
  </View>;
}
const s = StyleSheet.create({
  block: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: 6, paddingTop: 12 },
  title: { fontWeight: "700", fontSize: 18, color: colors.text },
  detail: { color: colors.textSoft, lineHeight: 20 },
  error: { color: colors.danger },
  done: { fontWeight: "600", color: colors.primaryDark, paddingVertical: 7 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingTop: 8 },
});
