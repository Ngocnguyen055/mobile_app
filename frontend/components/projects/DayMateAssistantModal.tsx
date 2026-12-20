import KeyboardFrame from "../ui/KeyboardFrame.tsx";
import { useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ProjectAnswer, ProjectAnswerSource } from "../../../shared/projectAnswers.ts";
import { useLanguage } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import type { Project } from "../../types/api.ts";
import Icon from "../ui/Icon.tsx";
import ProjectAnswers, { type ProjectAnswerTurn } from "./ProjectAnswers.tsx";
import { DialogModal } from "../ui/DialogProvider.tsx";
import { assistantAccessLabels, type useAssistantAccess } from "../../hooks/useAssistantAccess.ts";

export type AssistantScope = { projectId: string | null } | null;

export default function DayMateAssistantModal({ scope, projects, onClose, onScope, onSource, onDraft, onConfirmEvent, access, onSettings, onChange }: {
  onChange: (change: NonNullable<ProjectAnswer["change"]>) => Promise<void>;
  access: ReturnType<typeof useAssistantAccess>;
  onSettings: () => void;
  onConfirmEvent: (draft: NonNullable<ProjectAnswer["eventDraft"]>) => Promise<void>;
  scope: AssistantScope;
  projects: readonly Project[];
  onClose: () => void;
  onScope: (projectId: string | null) => void;
  onSource: (source: ProjectAnswerSource, projectId: string | null) => void;
  onDraft: (draft: NonNullable<ProjectAnswer["taskDraft"]>, projectId: string) => void;
}) {
  const { t } = useLanguage();
  const [sessions, setSessions] = useState<Record<string, ProjectAnswerTurn[]>>({});
  const [picking, setPicking] = useState(false);
  const level = access.level ?? "guide";
  const projectId = level === "guide" ? null : scope?.projectId ?? null;
  const key = projectId ?? "daymate";
  const app = t("Toàn bộ DayMate", "All DayMate");
  const projectNames = new Map(projects.map(({ _id, name }) => [_id, name]));
  const label = projectId ? projectNames.get(projectId) ?? t("Dự án đang chọn", "Selected project") : app;
  const choose = (id: string | null) => { setPicking(false); onScope(id); };
  const close = () => { setPicking(false); onClose(); };

  return <DialogModal visible={!!scope} onRequestClose={picking ? () => setPicking(false) : close}
    animationType="slide" presentationStyle="fullScreen" hardwareAccelerated>
    <SafeAreaView style={s.safe} accessibilityViewIsModal>
      <KeyboardFrame style={s.content}>
        {!access.level || access.failed ? <View style={s.scope}>
          <Pressable accessibilityRole="button" style={s.row} onPress={close}>
            <Icon name="arrow-left" size={20} /><Text style={s.label}>{t("Đóng trợ lý", "Close assistant")}</Text>
          </Pressable>
          {access.failed ? <Pressable accessibilityRole="button" style={s.row} onPress={() => void access.load()}>
            <Icon name="refresh-cw" size={18} /><Text style={s.label}>{t("Chưa kiểm tra được quyền. Thử lại", "Could not check access. Retry")}</Text>
          </Pressable> : <Text style={s.loading}>{t("Đang tải quyền…", "Loading access…")}</Text>}
        </View> : <ProjectAnswers key={key} level={level} projectId={projectId} turns={sessions[key] ?? []}
          direct={access.direct} onChange={onChange}
          onConfirmEvent={async draft => {
            try { await onConfirmEvent(draft); }
            catch (error) { void access.load(); throw error; }
          }}
          onUpdate={(update) => setSessions(current => {
            const turns = update(current[key] ?? []);
            const last = turns.at(-1);
            const change = last?.result?.change;
            if (last && change?.entity === "project" && change.removed && change.id === key)
              return { ...current, [key]: [], daymate: [...(current.daymate ?? []).slice(-29), last] };
            return { ...current, [key]: turns };
          })}
          onOpenSource={(source) => onSource(source, projectId)}
          onOpenTaskDraft={projectId ? (draft) => onDraft(draft, projectId) : undefined} onClose={close}
          scopePicker={<View style={s.scope}>
            <Pressable style={s.row} accessibilityRole="button" onPress={onSettings}>
              <Icon name="shield" color={colors.primaryDark} size={17} />
              <Text style={s.label}>{access.direct ? t("3 · Thực hiện ngay", "3 · Run immediately")
                : level === "confirm" ? t("3 · Xem lại trước khi lưu", "3 · Review before saving") : t(...assistantAccessLabels[level])}</Text>
              <Icon name="settings" size={17} />
            </Pressable>
            {level !== "guide" && <>
            <Pressable style={s.row} accessibilityRole="button" accessibilityState={{ expanded: picking }}
              accessibilityLabel={t(`Phạm vi hỏi đáp: ${label}`, `Assistant scope: ${label}`)}
              onPress={() => { Keyboard.dismiss(); setPicking((open) => !open); }}>
              <Icon name={projectId ? "folder" : "layers"} color={colors.primaryDark} size={17} />
              <Text style={s.label} numberOfLines={1}>{label}</Text>
              <Icon name={picking ? "chevron-up" : "chevron-down"} color={colors.textSoft} size={16} />
            </Pressable>
            {picking && <ScrollView accessibilityLabel={t("Chọn phạm vi", "Choose scope")} keyboardShouldPersistTaps="handled" style={s.options}>
              {[{ id: null, name: app }, ...projects.map((project) => ({
                id: project._id,
                name: [project.parentProject ? projectNames.get(project.parentProject) : "", project.name].filter(Boolean).join(" / "),
              }))].map(({ id, name }) => <Pressable key={id ?? "daymate"} style={s.row} accessibilityRole="button"
                accessibilityState={{ selected: id === projectId }} onPress={() => choose(id)}>
                <Text style={s.label}>{name}</Text>
                {id === projectId && <Icon name="check" color={colors.primaryDark} size={16} />}
              </Pressable>)}
            </ScrollView>}
            </>}
          </View>}
        />}
      </KeyboardFrame>
    </SafeAreaView>
  </DialogModal>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  loading: { paddingVertical: 16, color: colors.textSoft },
  content: { flex: 1, width: "100%", maxWidth: 860, alignSelf: "center" },
  scope: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8 },
  label: { flex: 1, color: colors.text, fontWeight: "600" },
  options: { maxHeight: 210, borderTopWidth: 1, borderColor: colors.border },
});
